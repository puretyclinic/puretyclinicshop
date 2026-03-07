const fetch = require('node-fetch');

// ─── DB-backed key storage ────────────────────────────────
let _db = null;
function setDb(db) { _db = db; }

function getSetting(key) {
  if (_db) {
    try {
      const row = _db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
      return row?.value || null;
    } catch {}
  }
  return null;
}

function getKey(name) {
  // Check env first, then settings DB
  if (process.env[name]) return process.env[name];
  if (_db) {
    try {
      const row = _db.prepare('SELECT value FROM settings WHERE key = ?').get(`ai_${name.toLowerCase()}`);
      if (row?.value) return row.value;
    } catch {}
  }
  return null;
}

// ─── Ollama Detection ─────────────────────────────────────
let _ollamaAvailable = null;
let _ollamaCheckedAt = 0;

// Warm Ollama check on startup so sync getProvider() works immediately
setTimeout(() => checkOllama().catch(() => {}), 500);

async function checkOllama() {
  // Cache result for 30 seconds
  if (_ollamaAvailable !== null && Date.now() - _ollamaCheckedAt < 30000) {
    return _ollamaAvailable;
  }
  const url = getOllamaUrl();
  try {
    const res = await fetch(`${url}/api/tags`, { timeout: 2000 });
    const data = await res.json();
    _ollamaAvailable = Array.isArray(data.models) && data.models.length > 0;
    _ollamaCheckedAt = Date.now();
    return _ollamaAvailable;
  } catch {
    _ollamaAvailable = false;
    _ollamaCheckedAt = Date.now();
    return false;
  }
}

function getOllamaUrl() {
  return getSetting('ai_ollama_url') || process.env.OLLAMA_URL || 'http://localhost:11434';
}

function getOllamaModel() {
  return getSetting('ai_ollama_model') || process.env.OLLAMA_MODEL || 'qwen2.5:32b';
}

async function listOllamaModels() {
  const url = getOllamaUrl();
  try {
    const res = await fetch(`${url}/api/tags`, { timeout: 3000 });
    const data = await res.json();
    return (data.models || []).map(m => ({
      name: m.name,
      size: m.size,
      modified: m.modified_at,
      sizeHuman: formatBytes(m.size)
    }));
  } catch {
    return [];
  }
}

function formatBytes(bytes) {
  if (!bytes) return '?';
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(0)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

// ─── Provider Detection ───────────────────────────────────
// Respects ai_provider setting in DB. Falls back to first available if unset.
function getProvider() {
  const saved = getSetting('ai_provider');
  if (saved === 'ollama') return _ollamaAvailable ? 'ollama' : null;
  if (saved === 'gemini' && getKey('GEMINI_API_KEY')) return 'gemini';
  if (saved === 'anthropic' && getKey('ANTHROPIC_API_KEY')) return 'anthropic';
  if (saved === 'openai' && getKey('OPENAI_API_KEY')) return 'openai';
  // No valid saved preference — auto-detect
  if (getKey('GEMINI_API_KEY')) return 'gemini';
  if (getKey('ANTHROPIC_API_KEY')) return 'anthropic';
  if (getKey('OPENAI_API_KEY')) return 'openai';
  if (_ollamaAvailable) return 'ollama';
  return null;
}

function isAIAvailable() {
  return getProvider() !== null;
}

// Async version — respects ai_provider setting, Ollama checked async
async function getProviderAsync() {
  const saved = getSetting('ai_provider');
  if (saved === 'ollama') return (await checkOllama()) ? 'ollama' : null;
  if (saved === 'gemini' && getKey('GEMINI_API_KEY')) return 'gemini';
  if (saved === 'anthropic' && getKey('ANTHROPIC_API_KEY')) return 'anthropic';
  if (saved === 'openai' && getKey('OPENAI_API_KEY')) return 'openai';
  // No valid saved preference — auto-detect
  if (getKey('GEMINI_API_KEY')) return 'gemini';
  if (getKey('ANTHROPIC_API_KEY')) return 'anthropic';
  if (getKey('OPENAI_API_KEY')) return 'openai';
  if (await checkOllama()) return 'ollama';
  return null;
}

async function isAIAvailableAsync() {
  return (await getProviderAsync()) !== null;
}

// ─── List All Available Providers ──────────────────────────
async function listProviders() {
  const providers = [];
  if (await checkOllama()) {
    const models = await listOllamaModels();
    providers.push({ id: 'ollama', name: 'Ollama (Local)', free: true, models: models.map(m => ({ id: m.name, name: m.name, size: m.sizeHuman })) });
  }
  if (getKey('GEMINI_API_KEY')) {
    providers.push({ id: 'gemini', name: 'Google Gemini', free: true, models: [
      { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash', size: 'Cloud' },
      { id: 'gemini-2.5-pro', name: 'Gemini 2.5 Pro', size: 'Cloud' },
      { id: 'gemini-2.0-flash', name: 'Gemini 2.0 Flash', size: 'Cloud' },
      { id: 'gemini-2.0-flash-lite', name: 'Gemini 2.0 Flash Lite', size: 'Cloud' }
    ]});
  }
  if (getKey('ANTHROPIC_API_KEY')) {
    providers.push({ id: 'anthropic', name: 'Anthropic Claude', free: false, models: [
      { id: 'claude-opus-4-6', name: 'Claude Opus 4.6', size: 'Cloud' },
      { id: 'claude-sonnet-4-6', name: 'Claude Sonnet 4.6', size: 'Cloud' },
      { id: 'claude-haiku-4-5-20251001', name: 'Claude Haiku 4.5', size: 'Cloud' }
    ]});
  }
  if (getKey('OPENAI_API_KEY')) {
    providers.push({ id: 'openai', name: 'OpenAI', free: false, models: [
      { id: 'gpt-4o-mini', name: 'GPT-4o Mini', size: 'Cloud' },
      { id: 'gpt-4o', name: 'GPT-4o', size: 'Cloud' }
    ]});
  }
  return providers;
}

// ─── Failover order: free first, paid as backup ─────
// Gemini (free) → Ollama (free/local) → Anthropic Haiku (cheap) → OpenAI
const FAILOVER_ORDER = ['gemini', 'ollama', 'anthropic', 'openai'];

function getAvailableProviders() {
  const available = [];
  if (getKey('GEMINI_API_KEY')) available.push('gemini');
  if (getKey('ANTHROPIC_API_KEY')) available.push('anthropic');
  if (getKey('OPENAI_API_KEY')) available.push('openai');
  if (_ollamaAvailable) available.push('ollama');
  return available;
}

// ─── Timeout helper ──────────────────────────────────────
function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, { ...options, signal: controller.signal })
    .finally(() => clearTimeout(timer));
}

// ─── Single-provider call (no retry) ─────────────────────
async function callProvider(provider, systemPrompt, userPrompt, maxTokens, temperature, model, timeout) {
  // ── Ollama (free, local) ──
  if (provider === 'ollama') {
    const url = getOllamaUrl();
    const m = model || getOllamaModel();
    const res = await fetchWithTimeout(`${url}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: m,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ],
        max_tokens: maxTokens,
        temperature
      })
    }, 60000);
    if (!res.ok) throw new Error(`Ollama: HTTP ${res.status}`);
    const data = await res.json();
    if (data.choices?.[0]?.message?.content) return data.choices[0].message.content.trim();
    if (data.error) throw new Error(`Ollama: ${data.error?.message || JSON.stringify(data.error)}`);
    throw new Error('Ollama: empty response');
  }

  // ── Google Gemini (free tier) ──
  if (provider === 'gemini') {
    const apiKey = getKey('GEMINI_API_KEY');
    const m = model || 'gemini-2.5-flash';
    // Gemini Pro requires thinking mode — don't set thinkingBudget:0 for Pro
    // Pro thinking tokens eat into maxOutputTokens, so boost it
    const genConfig = { maxOutputTokens: m.includes('-pro') ? Math.max(maxTokens * 3, 4000) : maxTokens, temperature };
    if (!m.includes('-pro')) {
      genConfig.thinkingConfig = { thinkingBudget: 0 };
    }
    const res = await fetchWithTimeout(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ parts: [{ text: userPrompt }] }],
        generationConfig: genConfig
      })
    }, timeout || (maxTokens > 4000 ? 120000 : 45000));
    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new Error(`Gemini: HTTP ${res.status} ${errBody.slice(0, 200)}`);
    }
    const data = await res.json();
    // Gemini Pro returns thinking + text parts — extract the non-thinking text
    const parts = data.candidates?.[0]?.content?.parts;
    if (parts && parts.length > 0) {
      const textPart = parts.find(p => !p.thought && p.text) || parts[0];
      if (textPart?.text) return textPart.text.trim();
    }
    if (data.error) throw new Error(`Gemini: ${data.error.message}`);
    throw new Error('Gemini: empty response');
  }

  // ── Anthropic (paid) ──
  if (provider === 'anthropic') {
    const anthropicTimeout = timeout || (maxTokens > 4000 ? 120000 : 45000);
    const res = await fetchWithTimeout('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': getKey('ANTHROPIC_API_KEY'),
        'anthropic-version': '2024-10-22'
      },
      body: JSON.stringify({
        model: model || 'claude-haiku-4-5-20251001',
        max_tokens: maxTokens,
        system: systemPrompt,
        messages: [{ role: 'user', content: userPrompt }],
        temperature
      })
    }, anthropicTimeout);
    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new Error(`Anthropic: HTTP ${res.status} ${errBody.slice(0, 200)}`);
    }
    const data = await res.json();
    if (data.content?.[0]?.text) return data.content[0].text.trim();
    if (data.error) throw new Error(`Anthropic: ${data.error.message}`);
    throw new Error('Anthropic: empty response');
  }

  // ── OpenAI (paid) ──
  if (provider === 'openai') {
    const res = await fetchWithTimeout('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${getKey('OPENAI_API_KEY')}`
      },
      body: JSON.stringify({
        model: model || 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ],
        max_tokens: maxTokens,
        temperature
      })
    }, 45000);
    if (!res.ok) throw new Error(`OpenAI: HTTP ${res.status}`);
    const data = await res.json();
    if (data.choices?.[0]?.message?.content) return data.choices[0].message.content.trim();
    if (data.error) throw new Error(`OpenAI: ${data.error.message}`);
    throw new Error('OpenAI: empty response');
  }

  throw new Error(`Unknown provider: ${provider}`);
}

// ─── Unified AI Call with Auto-Failover ──────────────────
async function aiCall(systemPrompt, userPrompt, opts = {}) {
  const maxTokens = opts.maxTokens || 2000;
  const temperature = opts.temperature || 0.7;

  // If caller forced a specific provider, try it once (no failover)
  if (opts.provider) {
    try {
      return await callProvider(opts.provider, systemPrompt, userPrompt, maxTokens, temperature, opts.model, opts.timeout);
    } catch (err) {
      console.log(`[ai] ${opts.provider} failed (forced):`, err.message);
      return null;
    }
  }

  // Build failover chain: preferred provider first, then rest in order
  const preferred = await getProviderAsync();
  const available = getAvailableProviders();
  const chain = [];
  if (preferred) chain.push(preferred);
  for (const p of FAILOVER_ORDER) {
    if (!chain.includes(p) && available.includes(p)) chain.push(p);
  }

  if (chain.length === 0) return null;

  // Try each provider in order until one succeeds
  for (const provider of chain) {
    try {
      const result = await callProvider(provider, systemPrompt, userPrompt, maxTokens, temperature, opts.model);
      if (result) {
        if (provider !== chain[0]) {
          console.log(`[ai] Failover: ${chain[0]} → ${provider} succeeded`);
        }
        return result;
      }
    } catch (err) {
      console.log(`[ai] ${provider} failed, trying next:`, err.message);
    }
  }

  console.log('[ai] All providers failed');
  return null;
}

// ─── Web Content Extraction for Cross-Analysis ─────────────
const urlRegex = /https?:\/\/[^\s<>"')\]]+/gi;

// Extract URLs from recent messages
function extractUrls(messages) {
  const urls = [];
  const seen = new Set();
  // Check last 20 messages for URLs
  for (const m of messages.slice(-20)) {
    const body = m.body || '';
    const matches = body.match(urlRegex) || [];
    for (let url of matches) {
      // Clean trailing punctuation
      url = url.replace(/[.,;:!?)]+$/, '');
      if (!seen.has(url)) {
        seen.add(url);
        urls.push({ url, from: m.direction === 'in' ? 'them' : 'me', msgBody: body });
      }
    }
  }
  return urls;
}

// ─── URL fetch cache (prevents repeated 12s timeouts) ─────
const _urlCache = new Map(); // url → { content, fetchedAt }
const URL_CACHE_TTL = 10 * 60 * 1000; // 10 minutes

// Fetch and extract readable text from a URL
async function fetchWebContent(url, maxLength = 3000) {
  // Return cached result if fresh
  const cached = _urlCache.get(url);
  if (cached && Date.now() - cached.fetchedAt < URL_CACHE_TTL) {
    return cached.content;
  }

  try {
    const https = require('https');
    const http = require('http');
    const mod = url.startsWith('https') ? https : http;

    const html = await new Promise((resolve, reject) => {
      const req = mod.get(url, {
        timeout: 3000,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml,*/*'
        }
      }, (response) => {
        // Follow redirects
        if (response.statusCode >= 300 && response.statusCode < 400 && response.headers.location) {
          let redirectUrl = response.headers.location;
          if (redirectUrl.startsWith('/')) {
            const u = new URL(url);
            redirectUrl = `${u.protocol}//${u.host}${redirectUrl}`;
          }
          const rMod = redirectUrl.startsWith('https') ? https : http;
          rMod.get(redirectUrl, { timeout: 3000, headers: { 'User-Agent': 'Mozilla/5.0' } }, (r2) => {
            let data = '';
            r2.on('data', chunk => { data += chunk; if (data.length > 100000) r2.destroy(); });
            r2.on('end', () => resolve(data));
          }).on('error', reject);
          return;
        }
        let data = '';
        response.on('data', chunk => { data += chunk; if (data.length > 100000) response.destroy(); });
        response.on('end', () => resolve(data));
      });
      req.on('error', reject);
      req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
    });

    // Extract useful content from HTML
    const result = htmlToText(html, url, maxLength);
    if (result) _urlCache.set(url, { content: result, fetchedAt: Date.now() });
    return result;
  } catch (err) {
    console.log(`[ai] Failed to fetch ${url}: ${err.message}`);
    _urlCache.set(url, { content: null, fetchedAt: Date.now() }); // Cache failures too
    return null;
  }
}

function htmlToText(html, url, maxLength) {
  if (!html) return null;

  // Extract metadata
  const titleMatch = html.match(/<title[^>]*>([^<]*)<\/title>/i);
  const descMatch = html.match(/<meta[^>]*name="description"[^>]*content="([^"]*)"/) ||
                   html.match(/<meta[^>]*property="og:description"[^>]*content="([^"]*)"/) ||
                   html.match(/<meta[^>]*content="([^"]*)"[^>]*property="og:description"/);
  const priceMatch = html.match(/(?:price|cost|amount)["':]*\s*\$?([\d,]+\.?\d*)/i) ||
                    html.match(/\$\s?([\d,]+\.?\d*)/);

  const title = titleMatch?.[1]?.trim() || '';
  const description = descMatch?.[1]?.trim() || '';

  // Strip HTML to get text content
  let text = html
    // Remove script, style, nav, header, footer
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<nav[\s\S]*?<\/nav>/gi, '')
    .replace(/<header[\s\S]*?<\/header>/gi, '')
    .replace(/<footer[\s\S]*?<\/footer>/gi, '')
    .replace(/<aside[\s\S]*?<\/aside>/gi, '')
    // Convert meaningful tags
    .replace(/<h[1-6][^>]*>(.*?)<\/h[1-6]>/gi, '\n## $1\n')
    .replace(/<li[^>]*>(.*?)<\/li>/gi, '- $1\n')
    .replace(/<p[^>]*>(.*?)<\/p>/gi, '$1\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    // Decode entities
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ')
    // Clean whitespace
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n\s*\n/g, '\n\n')
    .trim();

  // Build structured output
  let domain;
  try { domain = new URL(url).hostname; } catch { domain = url; }

  let result = `[Website: ${domain}]`;
  if (title) result += `\nTitle: ${title}`;
  if (description) result += `\nDescription: ${description}`;
  if (priceMatch) result += `\nPrice found: $${priceMatch[1]}`;

  // Add main content (truncated)
  const mainContent = text.substring(0, maxLength - result.length);
  if (mainContent.length > 100) {
    result += `\n\nContent:\n${mainContent}`;
  }

  return result.substring(0, maxLength);
}

// Fetch all URLs in conversation and return context string
async function fetchConversationUrls(messages) {
  // Fast-path: only check recent messages for URLs — skip fetch entirely if none
  const recentUrls = extractUrls(messages.slice(-5));
  if (recentUrls.length === 0) return '';

  const urls = extractUrls(messages);
  if (urls.length === 0) return '';

  console.log(`[ai] Fetching ${Math.min(urls.length, 3)} URL(s) for cross-analysis...`);

  // Fetch up to 3 URLs in parallel (most recent first)
  const toFetch = urls.slice(-3);
  const results = await Promise.all(
    toFetch.map(async ({ url, from }) => {
      const content = await fetchWebContent(url);
      if (!content) return null;
      return { url, from, content };
    })
  );

  const valid = results.filter(Boolean);
  if (valid.length === 0) return '';

  let context = '\n\n── REFERENCED WEBSITES ──\n';
  for (const r of valid) {
    context += `\n[Shared by ${r.from === 'them' ? 'them' : 'me'}: ${r.url}]\n${r.content}\n`;
  }
  context += '── END WEBSITES ──\n';

  return context;
}

// ─── Format Conversation for AI ───────────────────────────
function formatConversation(messages, contactName) {
  return messages.map(m => {
    const who = m.direction === 'in' ? (contactName || 'Them') : 'Me';
    return `[${m.created_at || ''}] ${who}: ${m.body}`;
  }).join('\n');
}

// Extract the user's texting style from outbound messages
function extractStyleSample(messages) {
  const outbound = messages.filter(m => m.direction === 'out' && m.body);
  if (outbound.length === 0) return '';
  const sample = outbound.slice(-10).map(m => m.body).join('\n');
  return sample;
}

// ─── Smart Deterministic Reply Engine ──────────────────────
// Actually reads the conversation, detects intent, matches tone
function buildSmartReply(messages, lastInbound, contactName) {
  const text = lastInbound.body;
  const lower = text.toLowerCase().trim();

  // Get user's texting style from their outbound messages
  const myMsgs = messages.filter(m => m.direction === 'out' && m.body).slice(-10);
  const avgLen = myMsgs.length > 0 ? Math.round(myMsgs.reduce((s, m) => s + m.body.length, 0) / myMsgs.length) : 30;
  const usesCaps = myMsgs.some(m => m.body === m.body.toUpperCase() && m.body.length > 2);
  const usesEmoji = myMsgs.some(m => /[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}]/u.test(m.body));
  const isCasual = avgLen < 40 || myMsgs.some(m => /\b(lol|haha|yo|bruh|bro|dude|nah|bet|fr|ngl|imo)\b/i.test(m.body));

  // Look at recent conversation flow (last 5 messages)
  const recent = messages.slice(-5);
  const lastFromMe = [...messages].reverse().find(m => m.direction === 'out');

  // ── Classify the inbound message type ──
  const isQuestion = lower.includes('?') || /^(do|does|did|is|are|was|were|can|could|would|will|shall|should|have|has|how|what|where|when|who|why|which)\b/i.test(lower);
  const isRequest = /\b(please|plz|pls|can you|could you|would you|need you to|don't|do not)\b/i.test(lower);
  const isGreeting = /^(hey|hi|hello|yo|sup|what's up|whats up|good morning|good evening|gm)\b/i.test(lower);
  const isAgreement = /^(ok|okay|k|sure|yes|yeah|yea|yep|bet|sounds good|perfect|great|cool|got it|word|aight|alright|deal)\b/i.test(lower);
  const isThankYou = /\b(thank|thanks|thx|ty|appreciate)\b/i.test(lower);
  const isApology = /\b(sorry|apolog|my bad|mb)\b/i.test(lower);
  const isUrgent = /\b(urgent|asap|emergency|help|now|immediately|hurry)\b/i.test(lower);
  const isNegative = /\b(no|nah|nope|can't|won't|don't want|not interested|stop)\b/i.test(lower);
  const isLink = /https?:\/\/|www\./i.test(lower);
  const isShort = lower.length < 15;
  const isEmoji = /^[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\s]+$/u.test(text.trim());
  const isLaugh = /\b(lol|lmao|haha|😂|🤣|😭)\b/i.test(lower);

  // ── Build contextual reply ──

  // Pure emoji → respond with emoji or short reaction
  if (isEmoji) return isCasual ? '😂' : 'Haha';

  // Laugh → match energy
  if (isLaugh && isShort) return isCasual ? 'lmaooo' : 'Haha for real';

  // Greeting
  if (isGreeting && isShort) {
    if (isCasual) return 'Yoo what\'s good';
    return 'Hey! What\'s up?';
  }

  // Thank you
  if (isThankYou) {
    if (isCasual) return 'Fasho';
    return 'Of course!';
  }

  // Apology
  if (isApology) {
    return isCasual ? 'You\'re good' : 'No worries at all';
  }

  // Agreement/acknowledgment — usually doesn't need a reply, but offer one
  if (isAgreement && isShort) {
    return isCasual ? 'Bet' : 'Sounds good';
  }

  // Urgent request
  if (isUrgent) {
    return isCasual ? 'On it rn' : 'On it right now';
  }

  // Negative / refusal
  if (isNegative && !isQuestion) {
    return isCasual ? 'All good' : 'No problem, understood';
  }

  // Link shared
  if (isLink) {
    return isCasual ? 'Bet lemme check that out' : 'Got it, I\'ll check it out';
  }

  // ── Request detection (someone asking you to do/not do something) ──
  if (isRequest) {
    // "Don't / do not / not in front of" patterns → acknowledge the boundary
    if (/\b(don't|do not|not in front|keep it|don't tell|don't mention|don't say)\b/i.test(lower)) {
      return isCasual ? 'Say less' : 'Got it, understood';
    }
    // General request
    return isCasual ? 'Got you' : 'Got it, will do';
  }

  // ── Question handling ──
  if (isQuestion) {
    // Yes/no question
    if (/^(do|does|did|is|are|was|were|can|could|would|will|shall|should|have|has)\b/i.test(lower)) {
      // Look at context — can't determine yes or no, so prompt user to choose
      return isCasual ? 'Hmm let me think on that' : 'Let me think about that and get back to you';
    }
    // When/where/what time
    if (/\b(when|what time|where|what place)\b/i.test(lower)) {
      return isCasual ? 'I\'ll lyk' : 'I\'ll let you know shortly';
    }
    // How are you / what's up
    if (/\b(how are you|how you doing|how's it going|what's up|what you doing|wyd)\b/i.test(lower)) {
      return isCasual ? 'I\'m good wbu' : 'Good! How about you?';
    }
    // General question
    return isCasual ? 'Hmm gimme a sec to think' : 'Good question — let me get back to you on that';
  }

  // ── Statement / informational message ──
  // Someone telling you something — acknowledge it contextually

  // Health / not feeling well (CHECK FIRST — overrides food/plans)
  if (/\b(sick|pain|hurt|cramp|headache|blood sugar|fever|nausea|throw up|doctor|hospital|tired|exhausted|not feeling|feel bad|feel like crap)\b/i.test(lower)) {
    return isCasual ? 'Damn you good? Take care of yourself fr' : 'Oh no, take care of yourself. Let me know if you need anything.';
  }

  // Feeling down / emotional
  if (/\b(stressed|anxious|depressed|overwhelmed|worried|scared|lonely|miss you|miss me|cry|crying)\b/i.test(lower)) {
    return isCasual ? 'I hear you bro, I\'m here if you need to talk' : 'I\'m sorry to hear that. I\'m here for you if you want to talk.';
  }

  // Mentions of time/plans
  if (/\b(tomorrow|tonight|today|this weekend|next week|later|soon|going to)\b/i.test(lower) && !(/\b(sick|pain|doctor|hospital)\b/i.test(lower))) {
    return isCasual ? 'Bet I\'m down' : 'Sounds good, I\'m in';
  }

  // Mentions of location/movement
  if (/\b(coming|headed|on my way|omw|pulling up|be there|leaving|left)\b/i.test(lower)) {
    return isCasual ? 'Bet' : 'Sounds good, see you soon';
  }

  // Mentions of money/business
  if (/\b(pay|payment|invoice|bill|money|cost|price|sent|transfer|venmo|zelle|cashapp)\b/i.test(lower)) {
    return isCasual ? 'Got it good looks' : 'Received, thanks';
  }

  // Mentions of food (only if not health-related)
  if (/\b(food|dinner|lunch|breakfast|hungry|restaurant|order)\b/i.test(lower) && !(/\b(sick|blood sugar|cramp|nausea)\b/i.test(lower))) {
    return isCasual ? 'Bet I\'m hungry too' : 'Sounds great, I\'m in';
  }

  // Short statement (just telling you something)
  if (isShort) {
    return isCasual ? 'Bet' : 'Got it';
  }

  // Medium-length message — acknowledge what they said
  if (lower.length < 100) {
    return isCasual ? 'I hear you' : 'Got it, makes sense';
  }

  // Longer message — they put thought into it
  return isCasual ? 'I feel you on that for real' : 'I hear you. Let me know if there\'s anything I can do.';
}

// ─── Smart Reply ──────────────────────────────────────────
async function generateReply(messages, contactName, opts = {}) {
  const convo = formatConversation(messages, contactName);
  const styleSample = extractStyleSample(messages);
  // Race URL fetch — cached = instant, uncached = 1.2s cap so AI fires quickly
  const webContext = await Promise.race([
    fetchConversationUrls(messages),
    new Promise(resolve => setTimeout(() => resolve(''), 1200))
  ]);

  const lastInbound = [...messages].reverse().find(m => m.direction === 'in');
  if (!lastInbound) return { reply: null, source: 'none' };

  const hasCustomInstruction = !!(opts.instruction && opts.instruction.trim());

  // Build system prompt — custom instruction takes PRIORITY when set
  let systemPrompt;

  if (hasCustomInstruction) {
    // Custom instruction IS the primary identity
    systemPrompt = `${opts.instruction.trim()}

Additional guidelines (secondary to the above):
- Keep replies short — iMessages are 1-3 sentences max unless the topic needs more.
- Match the user's texting style from their outbound messages below.
- Sound like a real person texting, not a bot or AI assistant.
${opts.tone ? `- Tone: ${opts.tone}` : ''}
- Output ONLY the reply text. No quotes, no explanation, no prefix.`;
  } else {
    // No custom instruction — use lead marketplace closer (buyer matching model)
    systemPrompt = `You are Chase's AI assistant at CA$H.BOT — an AI-powered lead marketplace that matches businesses with customers. You text like Chase: confident, brief, results-focused.

Your job: Figure out what this person's business is, then offer to find them BUYERS/CUSTOMERS through our AI matching system. We have 800+ qualified leads in our network.

Rules:
- Keep it SHORT. 1-3 sentences max. This is texting, not email.
- Sound like a real person, not a bot. Casual, direct, confident.
- If they tell you their business type, mirror it back with specifics about the buyers we can match them with.
- NEVER offer to build websites or demo sites. We find them CUSTOMERS.
- Ask what kind of clients they're looking for and how many they can handle.
- Get their email so you can send sample matched leads.
- If they ask about price, say it depends on volume and niche — you'll put together a custom quote.
- Frame everything as ROI: "What's one new client worth to you?"
- If they're not a business owner, find out what they need and be helpful.
- If this is clearly a personal conversation (family, friends), just be natural and helpful — don't pitch.
${opts.tone ? `- Desired tone: ${opts.tone}` : ''}

Output ONLY the reply text. No quotes, no explanation, no "Here's a draft:" prefix.`;
  }

  const userPrompt = `Here is the conversation with ${contactName || 'this contact'}:

${convo}
${webContext}
${styleSample ? `Here are examples of how I typically text (match this style):
${styleSample}

` : ''}Reply to their last message: "${lastInbound.body}"`;

  const aiReply = await aiCall(systemPrompt, userPrompt, { maxTokens: 800, temperature: 0.8 });

  if (aiReply) {
    return { reply: aiReply, source: getProvider() };
  }

  // When custom instruction is set, do NOT fall back to deterministic generic replies
  // Those replies have zero awareness of the prompt and will contradict it
  if (hasCustomInstruction) {
    return { reply: null, source: 'ai_failed' };
  }

  // No custom instruction — deterministic fallback is acceptable
  const deterministicDraft = buildSmartReply(messages, lastInbound, contactName);
  return { reply: deterministicDraft, source: 'deterministic' };
}

// ─── Conversation Analysis ────────────────────────────────
async function analyzeConversation(messages, contactName, aiOpts = {}) {
  if (!messages || messages.length === 0) {
    return { error: 'No messages to analyze' };
  }

  const convo = formatConversation(messages, contactName);

  // Basic stats (always available)
  const stats = {
    totalMessages: messages.length,
    inbound: messages.filter(m => m.direction === 'in').length,
    outbound: messages.filter(m => m.direction === 'out').length,
    avgLength: Math.round(messages.reduce((sum, m) => sum + (m.body?.length || 0), 0) / messages.length),
  };

  // Calculate response patterns
  let responseGaps = [];
  for (let i = 1; i < messages.length; i++) {
    if (messages[i].direction !== messages[i-1].direction && messages[i].created_at && messages[i-1].created_at) {
      const gap = new Date(messages[i].created_at) - new Date(messages[i-1].created_at);
      if (gap > 0 && gap < 86400000) { // less than 24 hours
        responseGaps.push({ who: messages[i].direction, gap });
      }
    }
  }

  const myGaps = responseGaps.filter(g => g.who === 'out').map(g => g.gap);
  const theirGaps = responseGaps.filter(g => g.who === 'in').map(g => g.gap);

  stats.myAvgResponseTime = myGaps.length > 0 ? formatDuration(myGaps.reduce((a,b) => a+b, 0) / myGaps.length) : 'N/A';
  stats.theirAvgResponseTime = theirGaps.length > 0 ? formatDuration(theirGaps.reduce((a,b) => a+b, 0) / theirGaps.length) : 'N/A';

  // Fetch any referenced websites
  const webContext = await fetchConversationUrls(messages);

  // AI analysis
  const systemPrompt = `You are analyzing an iMessage conversation. Provide a structured analysis in this exact JSON format:

{
  "sentiment": "positive|neutral|negative|mixed",
  "tone": "brief description of the overall tone",
  "topics": ["topic1", "topic2"],
  "relationship": "brief description of the relationship dynamic",
  "theirMood": "how they seem to be feeling",
  "actionItems": ["any pending actions or follow-ups"],
  "suggestedApproach": "how to best continue this conversation",
  "keyInsights": ["insight1", "insight2"]${webContext ? ',\n  "webReferences": ["summary of each referenced website and how it relates to the conversation"]' : ''}
}
${webContext ? '\nIMPORTANT: The conversation contains links to websites. Website content is provided below. Analyze the website content and incorporate it into your analysis — what are they sharing and why?' : ''}
Be specific and insightful. Focus on what's actually happening in the conversation, not generic observations. Output ONLY valid JSON.`;

  const userPrompt = `Analyze this conversation between me and ${contactName || 'this contact'}:\n\n${convo}${webContext}`;

  const aiResult = await aiCall(systemPrompt, userPrompt, { maxTokens: 1500, temperature: 0.3, ...aiOpts });

  let analysis = null;
  if (aiResult) {
    try {
      // Extract JSON from response (handle markdown code blocks)
      const jsonStr = aiResult.replace(/```json?\n?/g, '').replace(/```/g, '').trim();
      analysis = JSON.parse(jsonStr);
    } catch (err) {
      console.log('[ai] Failed to parse analysis JSON:', err.message);
      analysis = { raw: aiResult };
    }
  }

  return { stats, analysis, provider: aiOpts.provider || getProvider() || 'none' };
}

// ─── Thread Summarization ─────────────────────────────────
async function summarizeThread(messages, contactName, aiOpts = {}) {
  if (!messages || messages.length === 0) {
    return { summary: 'No messages to summarize.' };
  }

  const convo = formatConversation(messages, contactName);

  // Basic summary (always available)
  const firstDate = messages[0]?.created_at || 'unknown';
  const lastDate = messages[messages.length - 1]?.created_at || 'unknown';
  const basicSummary = `${messages.length} messages between ${firstDate} and ${lastDate}. ${messages.filter(m => m.direction === 'in').length} from ${contactName || 'them'}, ${messages.filter(m => m.direction === 'out').length} from you.`;

  const systemPrompt = `Summarize this iMessage conversation concisely. Include:
1. A 1-2 sentence overall summary
2. Key points discussed
3. Any decisions made or plans agreed on
4. Current status (is anything pending?)

Be specific — reference actual content from the messages. Keep it under 200 words.
Format as clean readable text, not JSON.`;

  const userPrompt = `Summarize this conversation with ${contactName || 'this contact'}:\n\n${convo}`;

  const aiSummary = await aiCall(systemPrompt, userPrompt, { maxTokens: 800, temperature: 0.3, ...aiOpts });

  return {
    summary: aiSummary || basicSummary,
    messageCount: messages.length,
    dateRange: { from: firstDate, to: lastDate },
    provider: getProvider() || 'deterministic'
  };
}

// ─── Generate Multiple Reply Options ──────────────────────
async function generateReplyOptions(messages, contactName) {
  const convo = formatConversation(messages, contactName);
  const lastInbound = [...messages].reverse().find(m => m.direction === 'in');

  if (!lastInbound) return { options: [] };

  const systemPrompt = `You are helping draft iMessage replies. Generate exactly 3 different reply options with different tones/approaches.

Output ONLY valid JSON in this format:
{
  "options": [
    { "tone": "casual", "reply": "the reply text" },
    { "tone": "professional", "reply": "the reply text" },
    { "tone": "brief", "reply": "the reply text" }
  ]
}

Each reply should be 1-3 sentences, natural, and actually responsive to the conversation. Make them genuinely different in approach, not just word variations.`;

  const userPrompt = `Conversation with ${contactName || 'this contact'}:\n\n${convo}\n\nGenerate 3 reply options for their last message: "${lastInbound.body}"`;

  const aiResult = await aiCall(systemPrompt, userPrompt, { maxTokens: 500, temperature: 0.9 });

  if (aiResult) {
    try {
      const jsonStr = aiResult.replace(/```json?\n?/g, '').replace(/```/g, '').trim();
      return JSON.parse(jsonStr);
    } catch {
      return { options: [{ tone: 'default', reply: aiResult }] };
    }
  }

  // Deterministic fallback
  const text = lastInbound.body.toLowerCase();
  return {
    options: [
      { tone: 'friendly', reply: text.includes('?') ? "Good question — let me check and get back to you!" : "Thanks for letting me know!" },
      { tone: 'professional', reply: text.includes('?') ? "I'll look into that and follow up shortly." : "Acknowledged, I'll take care of it." },
      { tone: 'brief', reply: text.includes('?') ? "On it" : "Got it" }
    ]
  };
}

// ─── Deep Suggest: Analysis + Tiered Replies ─────────────
// Single call that analyzes the conversation AND generates
// replies at different depth levels
async function deepSuggest(messages, contactName, customInstruction, aiOpts = {}) {
  if (!messages || messages.length === 0) {
    return { error: 'No messages to analyze' };
  }

  const lastInbound = [...messages].reverse().find(m => m.direction === 'in');
  if (!lastInbound) return { error: 'No inbound message to reply to' };

  const recent = messages.slice(-15);
  const text = lastInbound.body;
  const lower = text.toLowerCase().trim();

  // ── Step 1: Conversation Analysis (always runs, no AI needed) ──
  const analysis = analyzeMessage(recent, lastInbound, contactName);

  // ── Step 2: Generate tiered replies ──

  // QUICK — instant reactions, 1-5 words
  const quickReplies = generateQuickReplies(recent, lastInbound, analysis);

  // SMART — context-aware, matches their energy, 1-2 sentences
  const smartReply = buildSmartReply(recent, lastInbound, contactName);

  // DEEP — addresses everything, thorough, 2-4 sentences (deterministic)
  const deepReply = buildDeepReply(recent, lastInbound, analysis, contactName);

  const result = {
    analysis,
    replies: {
      quick: quickReplies,
      smart: smartReply,
      deep: deepReply
    },
    source: 'deterministic'
  };

  // ── Step 3: If AI available, generate real contextual replies ──
  if (isAIAvailable()) {
    const convo = formatConversation(recent, contactName);
    const styleSample = extractStyleSample(messages);
    const instruction = customInstruction || '';

    // Fetch URLs but don't block AI for more than 1.2s — cached URLs are instant,
    // un-cached URLs lose the race and AI fires without them (much faster UX)
    const webContext = await Promise.race([
      fetchConversationUrls(messages),
      new Promise(resolve => setTimeout(() => resolve(''), 1200))
    ]);

    const contactNotes = aiOpts.contactNotes || '';
    const systemPrompt = `You are helping someone reply to a text conversation. You must deeply understand what's happening emotionally, contextually, and socially — then generate replies that a real human would actually send.
${contactNotes ? `\nIMPORTANT — Private notes about ${contactName} (use this as background context, do NOT mention having these notes): ${contactNotes}` : ''}${webContext ? '\nIMPORTANT: The conversation references website(s). You MUST read and incorporate the website content provided below into your analysis and replies. Reference specific details from the website(s) when relevant — prices, listings, product info, article content, etc.' : ''}

Output ONLY valid JSON:
{
  "reading": "What is ${contactName} really saying here? What's the subtext? (1-2 sentences)",
  "mood": "Their emotional state in 2-3 words",
  "urgency": "low|medium|high",${webContext ? '\n  "web_summary": "Brief summary of what the referenced website(s) show and how it relates to the conversation",' : ''}
  "replies": [
    {"label": "Casual", "text": "A short, natural, chill reply (1-2 sentences max)"},
    {"label": "Supportive", "text": "An empathetic, emotionally aware reply"},
    {"label": "Direct", "text": "A straightforward, no-BS reply"},
    {"label": "Witty", "text": "A clever or funny reply that fits the moment"},
    {"label": "Thoughtful", "text": "A deeper reply that moves the conversation forward meaningfully"}
  ]
}

CRITICAL RULES:
- Read the ENTIRE conversation, not just the last message
- Each reply MUST directly reference specific things they said
- Sound like a real person texting — use lowercase, casual language, abbreviations if the user's style does
- NEVER use corporate phrases like "I appreciate you sharing" or "Going forward" or "That makes sense"
- Match the user's texting energy and style from their outbound messages
- If they're being emotional, acknowledge the specific emotion
- If they're asking something, actually answer it
- Each reply should be genuinely DIFFERENT in approach, not just different lengths of the same thing
- If websites were shared, USE the website content to inform your replies (mention specific details, prices, features, etc.)`;

    const userPrompt = `Conversation with ${contactName}:

${convo}
${webContext}
${styleSample ? `My texting style (match this):\n${styleSample}\n\n` : ''}Their last message: "${text}"${instruction ? `\n\nAdditional instruction from user: ${instruction}` : ''}`;

    try {
      const aiResult = await aiCall(systemPrompt, userPrompt, { maxTokens: webContext ? 1800 : 1400, temperature: 0.8, ...aiOpts });
      if (aiResult) {
        let jsonStr = aiResult.replace(/```json?\n?/g, '').replace(/```/g, '').trim();

        // If JSON is truncated (unterminated), attempt to salvage whatever parsed cleanly
        let parsed;
        try {
          parsed = JSON.parse(jsonStr);
        } catch {
          // Try to close truncated JSON by finding last complete key-value pair
          const lastComma = jsonStr.lastIndexOf(',"');
          const lastBrace = jsonStr.lastIndexOf('"}');
          const cutAt = lastBrace > lastComma ? lastBrace + 2 : (lastComma > 0 ? lastComma : -1);
          if (cutAt > 0) {
            try {
              parsed = JSON.parse(jsonStr.substring(0, cutAt) + ']}');
            } catch {
              // Last resort: extract just the reading/mood fields via regex
              const readingMatch = jsonStr.match(/"reading"\s*:\s*"([^"]{0,300})"/);
              const moodMatch = jsonStr.match(/"mood"\s*:\s*"([^"]{0,100})"/);
              if (readingMatch || moodMatch) {
                parsed = {
                  reading: readingMatch ? readingMatch[1] : undefined,
                  mood: moodMatch ? moodMatch[1] : undefined,
                  replies: []
                };
              }
            }
          }
        }

        if (parsed) {
          if (parsed.reading) result.analysis.reading = parsed.reading;
          if (parsed.mood) result.analysis.mood = parsed.mood;
          if (parsed.urgency) result.analysis.urgency = parsed.urgency;
          if (parsed.web_summary) result.analysis.web_summary = parsed.web_summary;

          if (parsed.replies && Array.isArray(parsed.replies) && parsed.replies.length > 0) {
            result.replies.ai = parsed.replies;
          }

          result.source = aiOpts.provider || getProvider();
        }
      }
    } catch (err) {
      console.log('[ai] Deep suggest AI enhancement failed:', err.message);
    }
  }

  return result;
}

// ── Analyze a single message in context ──
function analyzeMessage(messages, lastInbound, contactName) {
  const text = lastInbound.body;
  const lower = text.toLowerCase().trim();

  // Intent classification
  const isQuestion = lower.includes('?') || /^(do|does|did|is|are|was|were|can|could|would|will|shall|should|have|has|how|what|where|when|who|why|which)\b/i.test(lower);
  const isRequest = /\b(please|plz|pls|can you|could you|would you|need you to|don't|do not)\b/i.test(lower);
  const isGreeting = /^(hey|hi|hello|yo|sup|what's up|whats up|good morning|good evening|gm)\b/i.test(lower);
  const isAgreement = /^(ok|okay|k|sure|yes|yeah|yea|yep|bet|sounds good|perfect|great|cool|got it|word|aight|alright|deal)\b/i.test(lower);
  const isThankYou = /\b(thank|thanks|thx|ty|appreciate)\b/i.test(lower);
  const isApology = /\b(sorry|apolog|my bad|mb)\b/i.test(lower);
  const isUrgent = /\b(urgent|asap|emergency|help|now|immediately|hurry)\b/i.test(lower);
  const isEmotional = /\b(love|miss|worried|scared|angry|upset|happy|excited|sad|hurt)\b/i.test(lower);
  const isBusiness = /\b(payment|invoice|bill|money|price|cost|deal|contract|meeting|deadline|project)\b/i.test(lower);
  const isPlans = /\b(tomorrow|tonight|today|this weekend|next week|coming|going|plans|schedule|time)\b/i.test(lower);
  const isHealth = /\b(sick|pain|hurt|cramp|headache|blood sugar|fever|nausea|throw up|doctor|hospital|tired|exhausted|not feeling|feel bad|feel like crap|migraine|stomach)\b/i.test(lower);

  // Figure out the intent
  let intent = 'statement';
  if (isQuestion) intent = 'question';
  else if (isRequest) intent = 'request';
  else if (isGreeting) intent = 'greeting';
  else if (isAgreement) intent = 'acknowledgment';
  else if (isThankYou) intent = 'gratitude';
  else if (isApology) intent = 'apology';

  // Sentiment
  const posWords = ['thanks', 'great', 'awesome', 'perfect', 'love', 'amazing', 'good', 'haha', 'lol', 'nice', 'cool', 'bet', 'happy', 'excited', 'yes', 'sure'];
  const negWords = ['no', 'not', 'bad', 'wrong', 'sorry', 'unfortunately', 'can\'t', 'won\'t', 'problem', 'issue', 'upset', 'angry', 'sad', 'worried', 'stop', 'don\'t'];
  const pos = posWords.filter(w => lower.includes(w)).length;
  const neg = negWords.filter(w => lower.includes(w)).length;
  let sentiment = 'neutral';
  if (pos > neg + 1) sentiment = 'positive';
  else if (neg > pos + 1) sentiment = 'negative';
  else if (pos > 0 && neg > 0) sentiment = 'mixed';

  // Urgency
  let urgency = 'low';
  if (isUrgent) urgency = 'high';
  else if (isQuestion || isRequest) urgency = 'medium';

  // What are they really saying? (deterministic reading)
  let reading = '';
  if (isGreeting) reading = 'Starting a conversation — wants your attention';
  else if (isRequest && /\b(don't|do not|not in front|keep it)\b/i.test(lower)) reading = 'Setting a boundary — wants you to respect it';
  else if (isRequest) reading = 'Asking you to do something — expecting action';
  else if (isQuestion && /\b(when|what time|where)\b/i.test(lower)) reading = 'Needs logistics/details from you';
  else if (isQuestion && /\b(how are|how you|wyd|what\'s up)\b/i.test(lower)) reading = 'Checking in on you — social connection';
  else if (isQuestion) reading = 'Wants your input or answer';
  else if (isThankYou) reading = 'Expressing gratitude — conversation may be wrapping up';
  else if (isApology) reading = 'Acknowledging a mistake — looking for reassurance';
  else if (isAgreement) reading = 'Confirming/agreeing — may not need a reply';
  else if (isHealth) reading = 'Not feeling well — needs empathy, not logistics';
  else if (isEmotional) reading = 'Sharing feelings — wants emotional support';
  else if (isBusiness) reading = 'Business/money topic — be clear and specific';
  else if (isPlans) reading = 'Discussing plans — confirm or suggest specifics';
  else if (lower.length < 10) reading = 'Brief message — likely casual acknowledgment';
  else reading = 'Sharing information or updating you';

  // Topic detection
  const topics = [];
  if (isHealth) topics.push('health/wellbeing');
  if (isBusiness) topics.push('business/money');
  if (isPlans) topics.push('plans/scheduling');
  if (isEmotional) topics.push('emotional');
  if (/\b(food|dinner|lunch|hungry|restaurant)\b/i.test(lower) && !isHealth) topics.push('food');
  if (/\b(work|job|boss|office|client)\b/i.test(lower)) topics.push('work');
  if (/https?:\/\/|www\./i.test(lower)) topics.push('shared link');

  return {
    intent,
    sentiment,
    urgency,
    reading,
    mood: sentiment === 'positive' ? 'good vibes' : sentiment === 'negative' ? 'seems off' : 'neutral',
    topics,
    needsReply: intent !== 'acknowledgment',
    theirMessage: text
  };
}

// ── Generate quick one-liner replies ──
function generateQuickReplies(messages, lastInbound, analysis) {
  const lower = lastInbound.body.toLowerCase().trim();
  const myMsgs = messages.filter(m => m.direction === 'out' && m.body).slice(-5);
  const isCasual = myMsgs.some(m => /\b(lol|haha|yo|bro|bet|fr|ngl)\b/i.test(m.body)) || myMsgs.length === 0;

  const replies = [];

  switch (analysis.intent) {
    case 'question':
      replies.push({ label: 'Yes', text: isCasual ? 'Yeah' : 'Yes' });
      replies.push({ label: 'No', text: isCasual ? 'Nah' : 'No' });
      replies.push({ label: 'Maybe', text: isCasual ? 'Hmm maybe' : 'Maybe, let me think' });
      replies.push({ label: 'Later', text: isCasual ? 'Gimme a sec' : 'Let me get back to you' });
      break;
    case 'request':
      replies.push({ label: 'On it', text: isCasual ? 'Got you' : 'On it' });
      replies.push({ label: 'Done', text: isCasual ? 'Say less' : 'Understood' });
      replies.push({ label: 'Can\'t', text: isCasual ? 'Can\'t rn' : 'I can\'t right now' });
      break;
    case 'greeting':
      replies.push({ label: 'Hey', text: isCasual ? 'Yoo' : 'Hey!' });
      replies.push({ label: 'What\'s up', text: isCasual ? 'What\'s good' : 'What\'s up?' });
      break;
    case 'acknowledgment':
      replies.push({ label: 'Cool', text: isCasual ? 'Bet' : 'Sounds good' });
      replies.push({ label: '(no reply needed)', text: '' });
      break;
    case 'gratitude':
      replies.push({ label: 'Welcome', text: isCasual ? 'Fasho' : 'Of course!' });
      replies.push({ label: 'Anytime', text: isCasual ? 'Anytime g' : 'Anytime!' });
      break;
    case 'apology':
      replies.push({ label: 'It\'s fine', text: isCasual ? 'You\'re good' : 'No worries' });
      replies.push({ label: 'All good', text: isCasual ? 'All good bro' : 'It\'s all good' });
      break;
    default:
      replies.push({ label: 'Got it', text: isCasual ? 'Bet' : 'Got it' });
      replies.push({ label: 'Facts', text: isCasual ? 'Fr' : 'True' });
      replies.push({ label: 'Noted', text: isCasual ? 'Heard' : 'Noted' });
      break;
  }

  return replies;
}

// ── Build a deeper, more thorough reply ──
function buildDeepReply(messages, lastInbound, analysis, contactName) {
  const lower = lastInbound.body.toLowerCase().trim();
  const myMsgs = messages.filter(m => m.direction === 'out' && m.body).slice(-5);
  const isCasual = myMsgs.some(m => /\b(lol|haha|yo|bro|bet|fr|ngl)\b/i.test(m.body)) || myMsgs.length === 0;

  // Look at conversation context for a more thorough reply
  const recentInbound = messages.filter(m => m.direction === 'in').slice(-3);
  const hasMultipleTopics = recentInbound.length > 1;

  switch (analysis.intent) {
    case 'question': {
      if (/\b(when|what time|where)\b/i.test(lower)) {
        return isCasual
          ? 'Not 100% sure yet, lemme figure it out and I\'ll hit you back in a bit'
          : 'I need to check on that. I\'ll get back to you with the details shortly.';
      }
      if (/\b(how are|how you|wyd)\b/i.test(lower)) {
        return isCasual
          ? 'I\'m good just been busy with a bunch of stuff. What about you what\'s going on'
          : 'Doing well, thanks for asking! Been pretty busy lately. How about yourself?';
      }
      return isCasual
        ? 'That\'s a good question honestly. Lemme think about it and get back to you with a real answer'
        : 'Good question. Let me think that through and give you a proper answer. I\'ll follow up shortly.';
    }
    case 'request': {
      if (/\b(don't|do not|not in front|keep it)\b/i.test(lower)) {
        return isCasual
          ? 'I hear you 100%, won\'t be an issue. You have my word on that'
          : 'Absolutely, I completely understand. You have my word — it won\'t be an issue.';
      }
      return isCasual
        ? 'I got you, I\'ll handle that. Gonna take care of it and let you know when it\'s done'
        : 'Understood, I\'ll take care of it. I\'ll follow up once it\'s handled.';
    }
    case 'greeting':
      return isCasual
        ? 'Yoo what\'s good! Been a minute. What\'s going on with you'
        : 'Hey! Good to hear from you. What\'s going on?';
    case 'gratitude':
      return isCasual
        ? 'Of course bro anytime you need something just lmk. That\'s what I\'m here for'
        : 'Of course! Anytime. Don\'t hesitate to reach out if you need anything else.';
    case 'apology':
      return isCasual
        ? 'You\'re good for real don\'t even stress about it. We good'
        : 'No worries at all, really. Don\'t give it a second thought — we\'re all good.';
    default: {
      // Statement — acknowledge and engage
      if (analysis.topics.includes('business/money')) {
        return isCasual
          ? 'Got it, appreciate you letting me know. I\'ll take a look at everything and hit you back with where we\'re at'
          : 'Thanks for the update. I\'ll review everything and get back to you with my thoughts.';
      }
      if (analysis.topics.includes('plans/scheduling')) {
        return isCasual
          ? 'Bet that works for me. Just lmk if anything changes and I\'ll keep that time locked in'
          : 'That works for me. I\'ll keep that time open. Just let me know if anything changes.';
      }
      if (analysis.topics.includes('health/wellbeing')) {
        return isCasual
          ? 'Damn take it easy fr. Don\'t push yourself, just rest up and lmk if you need me to bring you anything'
          : 'Please take care of yourself and rest. Let me know if there\'s anything I can do to help.';
      }
      if (analysis.topics.includes('emotional')) {
        return isCasual
          ? 'I hear you bro for real. If you wanna talk about it more I\'m here, just lmk'
          : 'I hear you, and I appreciate you sharing that. I\'m here if you want to talk more about it.';
      }
      return isCasual
        ? 'I feel you on that honestly. Good to know, I\'ll keep that in mind going forward'
        : 'That makes sense, thanks for letting me know. I\'ll keep that in mind going forward.';
    }
  }
}

// ─── Sales Response (dedicated sales AI call) ────────────
async function salesResponse(systemPrompt, userPrompt) {
  const raw = await aiCall(systemPrompt, userPrompt, { maxTokens: 800, temperature: 0.5 });
  if (!raw) return null;

  try {
    let cleaned = raw.trim();
    // Strip markdown code fences if present
    if (cleaned.startsWith('```')) {
      cleaned = cleaned.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
    }
    const parsed = JSON.parse(cleaned);
    return {
      reply: parsed.reply || null,
      nextStage: parsed.nextStage || null,
      extractedInfo: parsed.extractedInfo || {}
    };
  } catch (err) {
    // Try regex salvage for partial JSON
    const replyMatch = raw.match(/"reply"\s*:\s*"([^"]+)"/);
    const stageMatch = raw.match(/"nextStage"\s*:\s*"([^"]+)"/);
    if (replyMatch) {
      return {
        reply: replyMatch[1],
        nextStage: stageMatch?.[1] || null,
        extractedInfo: {}
      };
    }
    console.log('[ai] salesResponse parse failed:', err.message);
    return null;
  }
}

// ─── Refine Draft ────────────────────────────────────────
// Fast single-pass refinement: takes a draft and a plain-English instruction
async function refineDraft(draft, instruction, messages, contactName) {
  const recentLines = (messages || []).slice(-5).map(m => {
    const who = m.direction === 'in' ? (contactName || 'Them') : 'Me';
    return `${who}: ${m.body}`;
  }).join('\n');

  const system = `You are refining a draft text message. Apply the instruction precisely while keeping the core meaning. Return ONLY the refined message text — no quotes, no explanation, no prefix.`;
  const prompt = `${recentLines ? `Conversation context:\n${recentLines}\n\n` : ''}Current draft: "${draft}"\n\nInstruction: ${instruction}\n\nRefined message:`;

  return aiCall(system, prompt, { maxTokens: 150, temperature: 0.7 });
}

// ─── Translate ───────────────────────────────────────────
async function translate(text, targetLang = 'English') {
  const system = `You are a translator. Translate the following text to ${targetLang}. Return ONLY the translated text, nothing else. If the text is already in ${targetLang}, return it as-is.`;
  const result = await aiCall(system, text, { maxTokens: 300, temperature: 0.3 });
  return { translation: result || text, source_text: text, target_lang: targetLang };
}

// ─── Helpers ──────────────────────────────────────────────
function formatDuration(ms) {
  if (ms < 60000) return `${Math.round(ms / 1000)}s`;
  if (ms < 3600000) return `${Math.round(ms / 60000)}m`;
  return `${(ms / 3600000).toFixed(1)}h`;
}

// ─── Smart Compose (Ghost Text) ──────────────────────────
async function complete(conversationContext, partialMessage) {
  const system = 'You are a message completion assistant. The user is typing a message in a conversation. Continue their message naturally. Return ONLY the completion text (the part that comes after what they typed), not the full message. Keep it short (1-2 sentences max). If the message seems complete, return empty string.';
  const prompt = `Recent conversation:\n${conversationContext}\n\nUser is currently typing: "${partialMessage}"\n\nComplete the message naturally:`;
  const result = await aiCall(system, prompt, { maxTokens: 60, temperature: 0.3 });
  return result ? result.trim() : '';
}

module.exports = {
  setDb,
  isAIAvailable,
  isAIAvailableAsync,
  getProvider,
  getProviderAsync,
  checkOllama,
  listOllamaModels,
  listProviders,
  getOllamaUrl,
  getOllamaModel,
  aiCall,
  generateReply,
  analyzeConversation,
  summarizeThread,
  generateReplyOptions,
  deepSuggest,
  refineDraft,
  translate,
  complete,
  salesResponse
};
