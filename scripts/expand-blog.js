const Database = require('better-sqlite3');
const db = new Database(require('path').join(__dirname, '..', 'data', 'purety.db'));

const posts = {
  'what-is-the-dutch-test-and-who-should-take-it': `
<p class="lede">The DUTCH test — short for <strong>Dried Urine Test for Comprehensive Hormones</strong> — has become one of the most useful tools in integrative medicine for understanding what your hormones are actually doing over a full 24-hour day. In our clinic, Dr. Dena runs it on patients who feel "off" but keep getting told their labs look normal. More often than not, this one test reveals exactly what's going on.</p>

<h2>What the DUTCH test actually measures</h2>
<p>A standard blood draw gives you a hormone snapshot — one moment in time. The problem is that many hormones (especially cortisol) swing dramatically across the day. A 9 a.m. cortisol reading tells you almost nothing about whether your stress response is collapsing at 3 p.m. or surging at 10 p.m.</p>
<p>The DUTCH test uses four small urine samples collected at different times across a single day, absorbed onto filter paper at home. That simple change in collection method unlocks a much richer picture:</p>
<ul>
  <li><strong>Sex hormones</strong> — estrogen (all three forms: E1, E2, E3), progesterone, testosterone, and DHEA</li>
  <li><strong>Hormone metabolites</strong> — how your liver is processing estrogen down the 2-OH, 4-OH, or 16-OH pathways, which has major implications for breast and hormonal cancer risk</li>
  <li><strong>The full cortisol curve</strong> — free cortisol and cortisone at four points, so you see whether your HPA axis is flat, spiky, or inverted</li>
  <li><strong>Melatonin</strong>, <strong>8-OHdG</strong> (a marker of oxidative DNA damage), and organic acid markers for neurotransmitter balance and B-vitamin status</li>
</ul>
<p>Put together, you get a hormonal biography — not just a single word.</p>

<h2>Who should consider taking it</h2>
<p>The DUTCH is not a screening test for healthy people with no symptoms. It shines when you are already asking questions your primary care has not been able to answer. The patients we order it for most often fall into one of these categories:</p>
<ul>
  <li><strong>Women in perimenopause</strong> (typically 38–52) with cycle changes, mood shifts, sleep disruption, or new weight gain around the midsection</li>
  <li><strong>Women with heavy, painful, or irregular cycles</strong>, or a history of fibroids, endometriosis, or PCOS</li>
  <li><strong>Anyone with unexplained fatigue</strong> who has already ruled out thyroid, iron, and B12 issues</li>
  <li><strong>People with insomnia</strong>, especially waking between 2–4 a.m. on a predictable schedule</li>
  <li><strong>Men over 40</strong> with low libido, brain fog, or loss of morning motivation</li>
  <li><strong>Women considering HRT</strong> who want a true baseline before starting</li>
  <li><strong>Anyone with a family history of hormone-sensitive cancers</strong> who wants to know how they are detoxifying estrogen</li>
</ul>

<h2>How to read your results (the 30-second version)</h2>
<p>When your report comes back, there are three things we look at first.</p>
<h3>1. The cortisol curve shape</h3>
<p>A healthy curve starts high in the morning (the "cortisol awakening response") and drops steadily through the day, reaching its low point around bedtime. A flat line means HPA exhaustion. A bedtime spike explains why you cannot fall asleep. An inverted curve — low in the morning, high at night — is classic burnout.</p>
<h3>2. Where your estrogen is going</h3>
<p>The 2-OH pathway is protective. The 4-OH pathway is reactive and associated with DNA damage. The 16-OH pathway is proliferative. If your metabolism is shunting estrogen down the 4 or 16 pathways, diet and targeted support (cruciferous vegetables, DIM, B vitamins, magnesium) can shift it.</p>
<h3>3. The progesterone-to-estrogen ratio</h3>
<p>"Estrogen dominance" is overused, but a low progesterone-to-estradiol ratio in the luteal phase is a real and common finding. It shows up as PMS, breast tenderness, anxiety, heavy periods, and sleep disruption in the second half of the cycle.</p>

<h2>How to prepare for the test</h2>
<p>The collection is genuinely easy — most patients do it on a weekend. Best practices:</p>
<ul>
  <li>For cycling women, collect on days 19–22 of a 28-day cycle (adjust proportionally for longer or shorter cycles)</li>
  <li>Avoid alcohol and heavy exercise the day before</li>
  <li>Stop biotin supplements for 72 hours (they can interfere with some assays)</li>
  <li>Do not change your usual caffeine intake — we want to see your real baseline, not a scrubbed one</li>
</ul>

<h2>Common objections — and honest answers</h2>
<p><strong>"Isn't this just a fancy version of a blood hormone panel?"</strong> No. Blood measures total hormone at one moment. DUTCH measures free (biologically active) hormones and their metabolites over 24 hours. For most symptoms, DUTCH is more clinically useful.</p>
<p><strong>"My doctor says hormone testing in perimenopause is pointless because hormones fluctuate."</strong> Hormones fluctuate within a cycle — but patterns across months are stable, and the cortisol and metabolite information is valid at any point in the cycle. The "it's too variable" response is often a way of saying the test isn't in that clinician's toolkit.</p>
<p><strong>"Is it covered by insurance?"</strong> Usually not. It runs around $400–550 out of pocket. For many of our patients, that is less than one round of trial-and-error prescriptions that were ordered without data.</p>

<h2>What to do after the results come back</h2>
<p>A DUTCH report is only useful if someone qualified walks you through it. Our office offers follow-up consults specifically to interpret the results and build a plan — which typically combines targeted supplements, cycle-aware dietary changes, sleep and stress work, and (when appropriate) bioidentical hormone support. The goal is never "get everything to the middle of the reference range." It is to match the hormonal pattern to the way you actually want to feel and function.</p>

<p><em>If you've been told your labs are normal but you don't feel normal, the DUTCH test is often the missing piece. <a href="/collections/testing-and-diagnostics">Browse our at-home test kits</a> to get started, or <a href="/contact.html">reach out</a> to book a consultation.</em></p>
`.trim(),

  'the-kids-medicine-cabinet-we-actually-use': `
<p class="lede">Every few months, a parent asks us the same question: "Forget what you prescribe — what do <em>you</em> actually give your own kids when they get sick?" This is our honest answer. Five products, plus the rules we follow about when to use them (and when to stop being a hero and call the pediatrician).</p>

<h2>Our household rules before reaching for anything</h2>
<p>Before we open the cabinet, we run through four questions. They save us from over-treating minor illness and from under-treating something that needs real medicine.</p>
<ol>
  <li><strong>Is this a fever over 102°F that has lasted more than 72 hours?</strong> Call the doctor, not the supplement shelf.</li>
  <li><strong>Is the child drinking, peeing, and making eye contact?</strong> Those three things are our "is this still home care" checklist.</li>
  <li><strong>Is the breathing labored?</strong> Ribs pulling in, belly breathing, or nostrils flaring means we go in person — not over text.</li>
  <li><strong>Has a rash appeared with fever?</strong> Some we treat, some need an ER. When in doubt, we go in.</li>
</ol>
<p>If the answers keep the child in the "home care" lane, we open the cabinet.</p>

<h2>1. Elderberry syrup — our first move for colds</h2>
<p>The research on elderberry isn't airtight, but the clinical signal is consistent: kids who start elderberry within the first 24–48 hours of a cold recover noticeably faster than those who don't. Our kids get a teaspoon three times a day at the first sniffle and for two days after symptoms resolve.</p>
<p>What we avoid: the bright-red supermarket gummies loaded with sugar and barely any standardized extract. We use a glycerin-based liquid with a known ratio.</p>

<h2>2. A kid-dosed zinc lozenge or drop</h2>
<p>Zinc lozenges reduce the duration of the common cold by about a day when started within the first 24 hours. The hard part is giving it to children — the lozenges are large and taste metallic. For our kids under 8, we use a liquid zinc acetate taken 3–4 times a day for five days max. Longer than that risks copper depletion, so we stop the moment symptoms turn the corner.</p>

<h2>3. Saline nasal spray + a bulb or Frida</h2>
<p>This is the unglamorous workhorse of the cabinet. A baby or young child who cannot clear their own nose will not sleep, eat, or stop coughing. A few sprays of isotonic saline followed by suction (bulb for tolerant kids, Frida for congested toddlers) often ends a four-hour meltdown in ten minutes. No supplement can replicate a clear airway.</p>

<h2>4. A children's probiotic — daily, not just when sick</h2>
<p>We take this one less seriously as a "sick day" product and more as a year-round foundation. Kids who take a clinically-studied multi-strain probiotic are sick less often and recover faster when they are. The two strains with the strongest pediatric evidence are <em>Lactobacillus rhamnosus GG</em> and <em>Bifidobacterium animalis subsp. lactis BB-12</em>. We look for a product that names those strains specifically, not a vague "proprietary blend."</p>
<p>The one exception: if a child is on antibiotics, we double the probiotic dose and continue for at least two weeks after the antibiotic course to help prevent post-antibiotic diarrhea and restore flora.</p>

<h2>5. A real, tested children's multivitamin with methylated B vitamins</h2>
<p>This is the one that surprises parents. We are not big on random multivitamins — a kid eating a rainbow of whole foods mostly doesn't need one. But realistically, most kids go through picky phases, and the standard gummy multis are almost entirely sugar with synthetic folic acid and cyanocobalamin (B12) that a surprising number of children cannot methylate well.</p>
<p>We pick a multi that uses methylfolate and methylcobalamin, has no added sugar, and actually dose-matches the child's age. It's not magic — but it covers the baseline on the weeks when dinner is "pizza, pizza, pizza."</p>

<h2>Things we deliberately do not keep on hand</h2>
<ul>
  <li><strong>OTC cough syrups for kids under 6.</strong> They don't work and the side effects aren't worth it. Honey (after age 1) is more effective for a dry cough.</li>
  <li><strong>Decongestant nasal sprays.</strong> Great for adults for two days, disastrous if used longer. We don't want them in arm's reach.</li>
  <li><strong>"Immunity boost" gummies that are mostly elderberry with 8 grams of sugar.</strong> The sugar undoes the immunity benefit.</li>
</ul>

<h2>When home care stops being enough</h2>
<p>This is the part we really want parents to take from this article. These are the moments we stop reaching for supplements and go see someone in person:</p>
<ul>
  <li>Any fever in a baby under 3 months</li>
  <li>A fever over 104°F at any age, or any fever lasting more than 72 hours</li>
  <li>Signs of dehydration — no wet diaper in 8 hours, no tears when crying, sunken soft spot</li>
  <li>Difficulty breathing, grunting, or a persistent cough with wheeze</li>
  <li>A stiff neck with fever</li>
  <li>A rash with fever (especially one that doesn't blanch under glass pressure)</li>
  <li>A child who looks "wrong" to you. Your parental instinct is a real data point and we take it seriously.</li>
</ul>

<h2>A note on dosing</h2>
<p>Every product in our cabinet has a pediatric dosing chart, and we follow it to the letter. Natural does not mean "unlimited." Elderberry, zinc, and even probiotics have upper bounds, and doubling a dose because it seems harmless is how we end up with upset stomachs or, with zinc, copper deficiency.</p>

<p><em>Our full line of children's remedies — formulated by Dr. Jonathan with pediatric-specific dosing — lives in the <a href="/collections/childrens-health">Children's Health collection</a>. And if you want to talk through what belongs in your cabinet specifically, <a href="/contact.html">send us a note</a>.</em></p>
`.trim(),

  'food-sensitivities-vs-food-allergies-whats-the-difference': `
<p class="lede">"My kid is allergic to dairy." "I'm allergic to gluten." These phrases get used interchangeably, but they describe two completely different processes in the body — with completely different stakes. Getting them mixed up can mean either under-reacting to something genuinely dangerous, or over-restricting a diet for something that would quietly resolve on its own. Here is the clearest way we know to think about the difference.</p>

<h2>Food allergy: an immune-system emergency</h2>
<p>A true food allergy is an IgE-mediated immune response. When the body sees an allergen, it produces IgE antibodies that trigger mast cells to release histamine — fast. The reaction is typically obvious, happens within minutes to two hours, and can include:</p>
<ul>
  <li>Hives or sudden, raised welts</li>
  <li>Swelling of the lips, tongue, or face</li>
  <li>Wheezing, tightness in the throat, or difficulty breathing</li>
  <li>Vomiting that begins minutes after eating</li>
  <li>In severe cases, a drop in blood pressure and loss of consciousness — anaphylaxis</li>
</ul>
<p>Anaphylaxis is life-threatening. There is no "wellness" alternative to an EpiPen in that moment. If a child (or an adult) has a history of even one swelling or breathing reaction, that family needs an emergency plan, an allergist, and epinephrine.</p>

<h3>How allergies are tested</h3>
<p>The gold standards are skin-prick testing and specific IgE blood testing, confirmed (when needed) with a supervised oral food challenge. Skin-prick in a qualified office is fast and precise. A "food allergy panel" ordered as a broad screen without symptoms tends to produce false positives, which is why we don't recommend it.</p>

<h2>Food sensitivity: slower, messier, and far more common</h2>
<p>A food sensitivity — sometimes called a food intolerance — is not an IgE allergy. It is usually either:</p>
<ul>
  <li>An enzyme issue (lactose intolerance, for example, is the body not making enough lactase)</li>
  <li>A non-IgE immune response involving IgG antibodies or T-cells</li>
  <li>An irritation of the gut lining that flares digestive and systemic symptoms</li>
</ul>
<p>The response is delayed — sometimes 6 to 72 hours after eating the food — and the symptoms are less dramatic but more quietly disruptive:</p>
<ul>
  <li>Bloating, gas, cramping, or loose stools</li>
  <li>Eczema flares or stubborn acne</li>
  <li>Sinus congestion, post-nasal drip, or chronic throat clearing</li>
  <li>Headaches, brain fog, or "I just feel off" days</li>
  <li>Unexplained fatigue, especially in the afternoon</li>
  <li>Joint aches without a clear orthopedic cause</li>
</ul>
<p>Because the reaction is delayed, it is genuinely hard to connect "that croissant on Sunday" to "my stiff hands and headache on Wednesday." This is why sensitivities are so often missed.</p>

<h2>Why the delayed-yogurt rash is probably not anaphylaxis</h2>
<p>Here is a scenario we see weekly: a toddler eats yogurt, and an hour or two later a rash appears on their cheeks. Parents understandably panic and wonder if it's an allergy. Most of the time, this is a food sensitivity or contact irritation — the delayed timing and absence of systemic symptoms are the clue. A true IgE milk allergy tends to produce hives within minutes, often with swelling or vomiting.</p>
<p>That does not mean ignore it. It means pay attention, track it, and bring the pattern to your clinician with dates and details rather than eliminating an entire food group on a hunch.</p>

<h2>How we identify a real sensitivity</h2>
<p>IgG food panels are popular, cheap, and controversial. Our honest take: they can be useful as a starting map, but they are not diagnostic on their own. What actually identifies a sensitivity with certainty is the <strong>elimination-and-challenge protocol</strong>:</p>
<ol>
  <li>Remove the suspect food completely for 21–28 days</li>
  <li>Track symptoms in a simple daily journal (we give patients a one-page template)</li>
  <li>Reintroduce the food in a generous portion on a single day, then wait 72 hours</li>
  <li>If symptoms return, that food is a real trigger for <em>your</em> body</li>
</ol>
<p>This is unglamorous but extraordinarily reliable. Lab tests can suggest. Elimination-and-challenge confirms.</p>

<h2>The usual suspects</h2>
<p>Across hundreds of patients, the foods that turn up most often in food sensitivity patterns are:</p>
<ul>
  <li><strong>Dairy</strong> — lactose for some, casein A1 protein for others</li>
  <li><strong>Gluten-containing grains</strong> — not always celiac, but genuine non-celiac sensitivity exists</li>
  <li><strong>Eggs</strong> — especially the whites</li>
  <li><strong>Soy</strong>, particularly processed soy</li>
  <li><strong>Corn</strong>, which is hidden in far more products than people realize</li>
  <li><strong>Nightshades</strong> (tomato, pepper, eggplant, potato) for a subset of patients with joint pain</li>
</ul>

<h2>When a sensitivity is actually a gut issue in disguise</h2>
<p>This is important: if someone reacts to nearly every food, the problem is usually not the food — it is the gut lining. Increased intestinal permeability (sometimes called "leaky gut") allows partially digested proteins to reach the immune system, which then reacts to many foods at once. In those cases, endless elimination diets make life miserable without fixing the cause. The real work is healing the lining (L-glutamine, zinc carnosine, deglycyrrhizinated licorice, bone broth) and addressing the reason it got inflamed in the first place — often stress, chronic NSAID use, or an overgrowth like SIBO.</p>

<h2>Children and sensitivity: the good news</h2>
<p>Most childhood food sensitivities — especially dairy and egg — resolve on their own by age 5–7 as the gut and immune system mature. This is one reason we are cautious about permanent elimination diets in young children unless there is a clear clinical reason. A short, intentional break and a careful reintroduction often ends the story.</p>

<h2>When to test, and what to test</h2>
<p>Ask for IgE allergy testing if there has ever been a hive, swelling, breathing, or anaphylactic reaction. Do not rely on sensitivity panels for that.</p>
<p>Consider a comprehensive sensitivity panel if symptoms are chronic, systemic, and you have already tried obvious eliminations without clarity. Use it as a <em>starting hypothesis</em> and confirm with elimination-and-challenge.</p>
<p>Consider a gut-lining panel (zonulin, calprotectin, a stool test) if many foods trigger symptoms, digestion is clearly off, or sensitivities keep reappearing.</p>

<p><em>If this sounds like you — or your kid — <a href="/collections/testing-and-diagnostics">our at-home test kits</a> are the same ones we use in clinic. And if you would rather have someone help you interpret the results, <a href="/contact.html">book a consult</a> and we'll walk it through together.</em></p>
`.trim()
};

const upd = db.prepare('UPDATE purety_blog_posts SET body = ?, updated_at = CURRENT_TIMESTAMP WHERE slug = ?');
for (const [slug, body] of Object.entries(posts)) {
  const r = upd.run(body, slug);
  const words = body.replace(/<[^>]*>/g,' ').split(/\s+/).filter(Boolean).length;
  console.log(`${slug}: ${words} words (changes: ${r.changes})`);
}
