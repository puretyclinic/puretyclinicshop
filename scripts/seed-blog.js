// Seed 3 starter blog articles for Purety Clinic
const db = require('../db');

const posts = [
  {
    slug: 'what-is-the-dutch-test-and-who-should-take-it',
    title: 'What Is the DUTCH Test — and Who Should Take It?',
    excerpt: 'A plain-English guide to the DUTCH hormone test: what it measures, who benefits, and how to read your results.',
    hero_image: 'https://puretyclinicshop.myshopify.com/cdn/shop/files/b6e6d47b8b6ccc24fdda4f3455f4897233fa8172.png?v=1749923486&width=1600',
    author: 'Dr. Dena Birch',
    body: `<p>If you have been told your hormones are "normal" by a standard blood test — but you still feel off — the DUTCH test is one of the most revealing tools we use in our clinic. Short for <strong>Dried Urine Test for Comprehensive Hormones</strong>, it is a lab analysis run on four small urine samples collected over a single day.</p>

<h2>What makes DUTCH different</h2>
<p>Most blood panels give you a single-snapshot read of total hormone levels. DUTCH goes further by measuring the <em>metabolites</em> your body actually produces as it processes estrogen, progesterone, testosterone, cortisol, and melatonin. Those metabolite ratios are where most of the useful clinical insight lives.</p>
<p>For example: a woman can have "normal" total estrogen but be pushing almost all of it down the 4-hydroxy pathway — a pattern associated with greater lifetime risk and with heavier, more painful cycles. Standard panels do not show you this. DUTCH does.</p>

<h2>Who benefits most</h2>
<ul>
  <li><strong>Women in perimenopause or menopause</strong> trying to decide whether HRT makes sense, and what dose.</li>
  <li><strong>Men with low energy, poor sleep, or low libido</strong> who want to see free vs. bound testosterone and how it is being converted.</li>
  <li><strong>Anyone with burnout, chronic stress, or insomnia</strong> — the 4-point cortisol and cortisone curve is unusually clear on DUTCH.</li>
  <li><strong>Women with PMS, cycle irregularity, PCOS, or endometriosis</strong> — estrogen clearance patterns matter enormously here.</li>
</ul>

<h2>What your results will tell you</h2>
<p>You will get a report covering:</p>
<ul>
  <li>Free cortisol rhythm across the day (and the cortisone "brake" ratio)</li>
  <li>Sex hormone totals <strong>and</strong> their 2-, 4-, and 16-hydroxy estrogen metabolites</li>
  <li>Progesterone metabolites (alpha- and beta-pregnanediol)</li>
  <li>Androgen pathway: DHEA, testosterone, DHT, and 5α vs 5β bias</li>
  <li>Melatonin (6-OH-melatonin-sulfate) — sleep hormone output</li>
  <li>Organic acid markers for B6, B12, glutathione status, and neurotransmitters</li>
</ul>

<h2>How to order and collect</h2>
<p>You order the kit, collect four urine samples on strips at home (waking, morning, dinner, bedtime), dry them, and mail them back in the prepaid envelope. Results typically return in 2–3 weeks. We strongly recommend reviewing your report with a practitioner who works with DUTCH regularly — the chart can be dense, and interpretation drives the plan.</p>

<blockquote>"A DUTCH is rarely the <em>first</em> test I order — but it is almost always the most <em>clarifying</em> test I order." — Dr. Dena Birch</blockquote>

<h2>A few things DUTCH is not</h2>
<p>It is not a replacement for blood work when diagnosing thyroid disease, anemia, insulin resistance, or diabetes. It is not a screening cancer test. And it should not be done while using over-the-counter melatonin or in the first two weeks after stopping birth control.</p>

<p>If you are ready to get real clarity on your hormones, you can <a href="/collections/testing-and-diagnostics">order a DUTCH test here</a>.</p>`
  },
  {
    slug: 'the-kids-medicine-cabinet-we-actually-use',
    title: "The Kids' Medicine Cabinet We Actually Use at Home",
    excerpt: "The five doctor-formulated products our family reaches for first when our kids get sick — and when to use each one.",
    hero_image: 'https://puretyclinicshop.myshopify.com/cdn/shop/files/logocolour.png?v=1665414764&width=1600',
    author: 'Dr. Jonathan Birch',
    body: `<p>As pediatric-focused physicians and parents of three, we have built our kids' medicine cabinet through twenty years of clinical practice — and a lot of middle-of-the-night troubleshooting. Here is exactly what we keep on hand, and when each one comes out.</p>

<h2>1. Elderberry syrup — at the first sniffle</h2>
<p>When a child walks in the door saying their throat "feels weird" or a sibling has started coughing, this is the first thing we hand them. Clinical trials in both children and adults show elderberry shortens the duration of upper respiratory illness. We dose it two to three times a day at the first sign and for the first 48 hours. It is the highest-leverage thing in the cabinet.</p>

<h2>2. Vitamin D3 liquid — year-round</h2>
<p>Vitamin D is boringly important. Children who run a consistently adequate vitamin D level get fewer respiratory infections, ear infections, and eczema flares. We use a clean D3 liquid (no sugar, no dyes) and dose it daily in fall, winter, and early spring. Sunnier months we scale back.</p>

<h2>3. Zinc lozenges or glycinate — once a cough or congestion starts</h2>
<p>Zinc shortens viral illness when started early — but only in the right form and dose. We prefer zinc glycinate or a well-made lozenge. It is a tool, not a daily supplement; we cycle it for the first three to five days of symptoms.</p>

<h2>4. A clean probiotic — after antibiotics, after a bug, and during travel</h2>
<p>When children take antibiotics, we overlap a multi-strain probiotic during the course and for two weeks after. We also use one proactively during travel and after stomach bugs. Not every product on the shelf is good; we look for clinically studied strains, refrigerated packaging, and no added fillers.</p>

<h2>5. A clean electrolyte — the moment a stomach bug starts</h2>
<p>Most "pediatric" electrolytes are packed with dyes, artificial sweeteners, and corn syrup. A clean electrolyte with real sodium, potassium, and a small amount of glucose rehydrates far better and does not aggravate an already unhappy gut. We keep packets in the cabinet and the car.</p>

<h2>What we do not keep in the cabinet</h2>
<ul>
  <li>Routine OTC cold-and-cough medicines for kids under 6 — the FDA does not recommend them for good reason</li>
  <li>Gummy "immune boost" vitamins with 10g of sugar per serving</li>
  <li>Expired supplements — we rotate stock twice a year</li>
</ul>

<h2>A note on fevers</h2>
<p>Fever is not the enemy. It is the immune system working. We intervene with fever reducers for comfort, not for numbers — and we always have a thermometer within reach.</p>

<p>All of the above are stocked in our <a href="/collections/children-s-health">Children's Health collection</a>. Build your cabinet once, and future-you will thank you at 2 a.m.</p>`
  },
  {
    slug: 'food-sensitivities-vs-food-allergies-whats-the-difference',
    title: "Food Sensitivities vs. Food Allergies: What's the Difference?",
    excerpt: "Why your kid's rash after yogurt is probably not anaphylaxis — and how delayed food reactions actually show up.",
    hero_image: 'https://puretyclinicshop.myshopify.com/cdn/shop/files/b6e6d47b8b6ccc24fdda4f3455f4897233fa8172.png?v=1749923486&width=1600',
    author: 'Dr. Dena Birch',
    body: `<p>"I think my child is allergic to dairy" is one of the most common things we hear in the office. Nine times out of ten, it is not a classic allergy — it is a sensitivity. The two are different conditions with different tests, different timelines, and very different stakes.</p>

<h2>Classic food allergy (IgE-mediated)</h2>
<p>A true food allergy involves IgE antibodies. The reaction is fast (minutes to two hours), visible, and sometimes dangerous: hives, swelling of the lips or tongue, wheezing, vomiting, or anaphylaxis. The top eight — peanut, tree nut, egg, milk, soy, wheat, fish, shellfish — cause the bulk of severe cases.</p>
<ul>
  <li><strong>Tested with:</strong> skin-prick test or blood IgE panel, done with an allergist</li>
  <li><strong>Treatment:</strong> strict avoidance plus an epinephrine auto-injector for severe cases</li>
</ul>

<h2>Food sensitivity (IgG or non-IgE)</h2>
<p>Food sensitivities are a slower, lower-grade immune response — usually IgG-mediated, sometimes involving other pathways. Symptoms show up <em>hours to days</em> after eating and often look like:</p>
<ul>
  <li>Eczema flares, acne, or puffy under-eye "allergic shiners"</li>
  <li>Brain fog, headaches, or afternoon fatigue</li>
  <li>Loose stools, constipation, bloating, or reflux</li>
  <li>Joint or muscle stiffness in the morning</li>
  <li>Behavioral changes in kids — especially irritability or difficulty sleeping</li>
</ul>
<p>Because the timing is delayed and the symptoms are fuzzy, sensitivities are almost impossible to nail down by elimination alone. This is where at-home testing shines.</p>

<h2>How we test sensitivities</h2>
<p>We most often run the <strong>US BioTek IgG panel</strong>. A small finger-stick sample returns a clear report showing reactivity to 96 or 144 common foods. In practice, the result lets a family pull the top three or four offenders for 60–90 days, let the gut heal, and then reintroduce to confirm. It saves months of guesswork.</p>

<h2>Why sensitivities flare in the first place</h2>
<p>Increased intestinal permeability ("leaky gut") is almost always upstream. When the gut barrier is compromised — from stress, antibiotics, alcohol, low stomach acid, or chronic inflammation — large food proteins cross into circulation and the immune system gets involved. Healing the gut often resolves half the sensitivities on the list.</p>

<blockquote>"Food sensitivities are a symptom of a deeper story. We use the test to reduce noise while we fix the gut — not as a life sentence of avoidance." — Dr. Dena Birch</blockquote>

<h2>Four things you can do this week</h2>
<ol>
  <li>Write down, for seven days, what your child eats and any symptom that shows up within 48 hours.</li>
  <li>Pull processed gluten and dairy for two weeks as a rough experiment.</li>
  <li>Add a clean multi-strain probiotic and a daily mineral-rich broth.</li>
  <li>If symptoms are persistent, order a proper <a href="/collections/testing-and-diagnostics">food sensitivity panel</a> and let the data do the heavy lifting.</li>
</ol>

<p>If you are unsure whether you are dealing with an allergy or a sensitivity, rule out allergy first with a board-certified allergist. Sensitivities can wait; true IgE allergies cannot.</p>`
  }
];

const insert = db.prepare(`INSERT OR IGNORE INTO purety_blog_posts (slug, title, excerpt, body, hero_image, author, status) VALUES (?, ?, ?, ?, ?, ?, 'published')`);
let added = 0;
for (const p of posts) {
  const r = insert.run(p.slug, p.title, p.excerpt, p.body, p.hero_image, p.author);
  if (r.changes > 0) added++;
}
console.log(`[blog-seed] added ${added} of ${posts.length} posts`);
