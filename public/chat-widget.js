(function() {
  const CHAT_STYLES = `
    .purety-chat-btn {
      position: fixed; bottom: 24px; right: 24px; z-index: 9999;
      width: 60px; height: 60px; border-radius: 50%;
      background: #ab8c52; border: none; cursor: pointer;
      box-shadow: 0 4px 16px rgba(171,140,82,0.4);
      display: flex; align-items: center; justify-content: center;
      transition: transform 0.2s, box-shadow 0.2s;
    }
    .purety-chat-btn:hover { transform: scale(1.08); box-shadow: 0 6px 24px rgba(171,140,82,0.5); }
    .purety-chat-btn svg { width: 28px; height: 28px; fill: #fff; }
    .purety-chat-btn .close-icon { display: none; }
    .purety-chat-btn.open .chat-icon { display: none; }
    .purety-chat-btn.open .close-icon { display: block; }

    .purety-chat-window {
      position: fixed; bottom: 96px; right: 24px; z-index: 9998;
      width: 380px; max-width: calc(100vw - 32px); height: 520px; max-height: calc(100vh - 120px);
      background: #fff; border-radius: 16px;
      box-shadow: 0 8px 40px rgba(0,0,0,0.15);
      display: none; flex-direction: column; overflow: hidden;
      font-family: 'Inter', -apple-system, sans-serif;
    }
    .purety-chat-window.open { display: flex; animation: pcSlideUp 0.25s ease; }
    @keyframes pcSlideUp { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: translateY(0); } }

    .purety-chat-header {
      background: #ab8c52; color: #fff; padding: 16px 20px;
      display: flex; align-items: center; gap: 12px; flex-shrink: 0;
    }
    .purety-chat-header .avatar {
      width: 36px; height: 36px; border-radius: 50%; background: rgba(255,255,255,0.2);
      display: flex; align-items: center; justify-content: center; font-size: 18px; flex-shrink: 0;
    }
    .purety-chat-header .info { flex: 1; }
    .purety-chat-header .name { font-weight: 600; font-size: 15px; }
    .purety-chat-header .status { font-size: 12px; opacity: 0.85; }

    .purety-chat-messages {
      flex: 1; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 12px;
      background: #faf8f4;
    }
    .purety-chat-messages::-webkit-scrollbar { width: 4px; }
    .purety-chat-messages::-webkit-scrollbar-thumb { background: #ddd; border-radius: 4px; }

    .pc-msg { max-width: 82%; padding: 10px 14px; border-radius: 16px; font-size: 14px; line-height: 1.5; word-wrap: break-word; }
    .pc-msg.bot { background: #fff; color: #1a1a1a; align-self: flex-start; border-bottom-left-radius: 4px; box-shadow: 0 1px 3px rgba(0,0,0,0.06); }
    .pc-msg.user { background: #ab8c52; color: #fff; align-self: flex-end; border-bottom-right-radius: 4px; }
    .pc-msg.bot a { color: #ab8c52; text-decoration: underline; }

    .pc-suggestions { display: flex; flex-wrap: wrap; gap: 6px; align-self: flex-start; }
    .pc-suggestions button {
      background: #fff; border: 1px solid #e5e0d8; color: #ab8c52; padding: 6px 12px;
      border-radius: 20px; font-size: 13px; cursor: pointer; font-family: inherit;
      transition: background 0.15s, border-color 0.15s;
    }
    .pc-suggestions button:hover { background: #f5edd8; border-color: #ab8c52; }

    .pc-typing { align-self: flex-start; display: flex; gap: 4px; padding: 12px 16px; background: #fff; border-radius: 16px; border-bottom-left-radius: 4px; box-shadow: 0 1px 3px rgba(0,0,0,0.06); }
    .pc-typing span { width: 6px; height: 6px; border-radius: 50%; background: #ccc; animation: pcBounce 1.2s infinite; }
    .pc-typing span:nth-child(2) { animation-delay: 0.2s; }
    .pc-typing span:nth-child(3) { animation-delay: 0.4s; }
    @keyframes pcBounce { 0%, 60%, 100% { transform: translateY(0); } 30% { transform: translateY(-6px); } }

    .purety-chat-input {
      display: flex; align-items: center; gap: 8px; padding: 12px 16px;
      border-top: 1px solid #e5e0d8; background: #fff; flex-shrink: 0;
    }
    .purety-chat-input input {
      flex: 1; border: 1px solid #e5e0d8; border-radius: 24px; padding: 10px 16px;
      font-size: 14px; font-family: inherit; outline: none; background: #faf8f4;
      transition: border-color 0.15s;
    }
    .purety-chat-input input:focus { border-color: #ab8c52; }
    .purety-chat-input button {
      width: 38px; height: 38px; border-radius: 50%; background: #ab8c52;
      border: none; cursor: pointer; display: flex; align-items: center; justify-content: center;
      transition: background 0.15s; flex-shrink: 0;
    }
    .purety-chat-input button:hover { background: #c4a86e; }
    .purety-chat-input button:disabled { background: #ddd; cursor: not-allowed; }
    .purety-chat-input button svg { width: 18px; height: 18px; fill: #fff; }

    .pc-product-card {
      background: #fff; border: 1px solid #e5e0d8; border-radius: 12px; overflow: hidden;
      max-width: 82%; align-self: flex-start; box-shadow: 0 1px 3px rgba(0,0,0,0.06);
    }
    .pc-product-card img { width: 100%; height: 120px; object-fit: cover; }
    .pc-product-card .pc-card-body { padding: 10px 12px; }
    .pc-product-card .pc-card-name { font-weight: 600; font-size: 13px; color: #1a1a1a; margin-bottom: 4px; }
    .pc-product-card .pc-card-price { color: #ab8c52; font-weight: 600; font-size: 14px; }
    .pc-product-card .pc-card-link { display: block; text-align: center; padding: 8px; background: #f5edd8; color: #ab8c52; font-size: 13px; font-weight: 500; text-decoration: none; }
    .pc-product-card .pc-card-link:hover { background: #ab8c52; color: #fff; }

    @media (max-width: 480px) {
      .purety-chat-window { bottom: 0; right: 0; width: 100vw; height: 100vh; max-height: 100vh; border-radius: 0; }
      .purety-chat-btn { bottom: 16px; right: 16px; width: 54px; height: 54px; }
    }
  `;

  let sessionId = localStorage.getItem('purety_chat_session') || generateId();
  localStorage.setItem('purety_chat_session', sessionId);
  let chatOpen = false;
  let messages = [];

  function generateId() {
    return 'pc_' + Date.now().toString(36) + Math.random().toString(36).substr(2, 6);
  }

  function init() {
    const style = document.createElement('style');
    style.textContent = CHAT_STYLES;
    document.head.appendChild(style);

    const btn = document.createElement('button');
    btn.className = 'purety-chat-btn';
    btn.setAttribute('aria-label', 'Chat with us');
    btn.innerHTML = `
      <svg class="chat-icon" viewBox="0 0 24 24"><path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H6l-2 2V4h16v12z"/></svg>
      <svg class="close-icon" viewBox="0 0 24 24"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>
    `;
    btn.onclick = toggleChat;
    document.body.appendChild(btn);

    const win = document.createElement('div');
    win.className = 'purety-chat-window';
    win.id = 'puretyChatWindow';
    win.innerHTML = `
      <div class="purety-chat-header">
        <div class="avatar">🌿</div>
        <div class="info">
          <div class="name">Purety Assistant</div>
          <div class="status">Ask about products, health & more</div>
        </div>
      </div>
      <div class="purety-chat-messages" id="puretyChatMessages"></div>
      <div class="purety-chat-input">
        <input type="text" id="puretyChatInput" placeholder="Ask a question..." autocomplete="off">
        <button id="puretyChatSend" aria-label="Send">
          <svg viewBox="0 0 24 24"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/></svg>
        </button>
      </div>
    `;
    document.body.appendChild(win);

    document.getElementById('puretyChatSend').onclick = sendMessage;
    document.getElementById('puretyChatInput').addEventListener('keydown', function(e) {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
    });

    loadHistory();
  }

  function toggleChat() {
    chatOpen = !chatOpen;
    const btn = document.querySelector('.purety-chat-btn');
    const win = document.getElementById('puretyChatWindow');
    btn.classList.toggle('open', chatOpen);
    win.classList.toggle('open', chatOpen);
    if (chatOpen && messages.length === 0) {
      showWelcome();
    }
    if (chatOpen) {
      setTimeout(() => document.getElementById('puretyChatInput').focus(), 100);
    }
  }

  function showWelcome() {
    addBotMessage("Hi! I'm the Purety Clinic assistant. I can help you find the right supplements, learn about our diagnostic tests, or answer questions about Dr. Birch's formulations. What can I help with?");
    showSuggestions([
      "What's best for kids' health?",
      "Tell me about your testing kits",
      "Help me find the right supplement",
      "What makes Purety different?"
    ]);
  }

  function addBotMessage(text) {
    messages.push({ role: 'bot', text });
    renderMessage('bot', text);
    saveHistory();
  }

  function addUserMessage(text) {
    messages.push({ role: 'user', text });
    renderMessage('user', text);
    saveHistory();
  }

  function renderMessage(role, text) {
    const container = document.getElementById('puretyChatMessages');
    const div = document.createElement('div');
    div.className = 'pc-msg ' + role;
    div.innerHTML = formatText(text);
    container.appendChild(div);
    container.scrollTop = container.scrollHeight;
  }

  function escapeHtml(str) {
    const d = document.createElement('div');
    d.textContent = str;
    return d.innerHTML;
  }

  function formatText(text) {
    const safe = escapeHtml(text);
    return safe
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\[(.+?)\]\((https?:\/\/[^\)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
      .replace(/\[(.+?)\]\((\/[^\)]+)\)/g, '<a href="$2">$1</a>')
      .replace(/\n/g, '<br>');
  }

  function showSuggestions(options) {
    const container = document.getElementById('puretyChatMessages');
    const div = document.createElement('div');
    div.className = 'pc-suggestions';
    options.forEach(opt => {
      const btn = document.createElement('button');
      btn.textContent = opt;
      btn.onclick = function() {
        div.remove();
        sendMessage(opt);
      };
      div.appendChild(btn);
    });
    container.appendChild(div);
    container.scrollTop = container.scrollHeight;
  }

  function showProductCard(product) {
    const container = document.getElementById('puretyChatMessages');
    const card = document.createElement('div');
    card.className = 'pc-product-card';
    const img = product.image_urls ? product.image_urls.split(',')[0] : '';
    card.innerHTML = `
      ${img ? `<img src="${img}" alt="${product.name}" loading="lazy">` : ''}
      <div class="pc-card-body">
        <div class="pc-card-name">${product.name}</div>
        <div class="pc-card-price">$${parseFloat(product.price).toFixed(2)}</div>
      </div>
      <a class="pc-card-link" href="${product.slug ? '/products/'+product.slug : '/product.html?id='+product.id}">View Product →</a>
    `;
    container.appendChild(card);
    container.scrollTop = container.scrollHeight;
  }

  function showTyping() {
    const container = document.getElementById('puretyChatMessages');
    const div = document.createElement('div');
    div.className = 'pc-typing';
    div.id = 'puretyChatTyping';
    div.innerHTML = '<span></span><span></span><span></span>';
    container.appendChild(div);
    container.scrollTop = container.scrollHeight;
  }

  function hideTyping() {
    const el = document.getElementById('puretyChatTyping');
    if (el) el.remove();
  }

  async function sendMessage(text) {
    const input = document.getElementById('puretyChatInput');
    const msg = text || input.value.trim();
    if (!msg) return;
    input.value = '';

    const suggestions = document.querySelectorAll('.pc-suggestions');
    suggestions.forEach(s => s.remove());

    addUserMessage(msg);
    showTyping();

    const sendBtn = document.getElementById('puretyChatSend');
    sendBtn.disabled = true;

    try {
      const currentPage = window.location.pathname + window.location.search;
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: msg,
          sessionId: sessionId,
          page: currentPage,
          history: messages.slice(-10).map(m => ({ role: m.role === 'bot' ? 'assistant' : 'user', content: m.text }))
        })
      });

      hideTyping();
      const data = await res.json();

      if (data.reply) {
        addBotMessage(data.reply);
      }

      if (data.products && data.products.length > 0) {
        data.products.slice(0, 3).forEach(p => showProductCard(p));
      }

      if (data.suggestions && data.suggestions.length > 0) {
        showSuggestions(data.suggestions);
      }
    } catch (err) {
      hideTyping();
      addBotMessage("Sorry, I'm having trouble connecting right now. Feel free to browse our products or reach out through our contact page!");
    }

    sendBtn.disabled = false;
    input.focus();
  }

  function saveHistory() {
    try {
      const toSave = messages.slice(-30);
      localStorage.setItem('purety_chat_history', JSON.stringify(toSave));
    } catch(e) {}
  }

  function loadHistory() {
    try {
      const saved = JSON.parse(localStorage.getItem('purety_chat_history') || '[]');
      if (saved.length > 0) {
        messages = saved;
        saved.forEach(m => renderMessage(m.role, m.text));
      }
    } catch(e) {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
