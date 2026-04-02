import './_group.css';

interface Product {
  id: number;
  name: string;
  price: number;
  image: string;
  step: string;
}

interface Routine {
  title: string;
  subtitle: string;
  color: string;
  borderColor: string;
  bgColor: string;
  products: Product[];
}

const routines: Routine[] = [
  {
    title: 'Anti-Aging Routine',
    subtitle: 'Visibly reduce fine lines and restore youthful elasticity with clinical-strength peptides and vitamin C.',
    color: '#8B6914',
    borderColor: '#d4b974',
    bgColor: '#faf6ee',
    products: [
      { id: 47, name: 'Soothing Cleanser', price: 36, image: 'https://cdn.shopify.com/s/files/1/0565/2905/9975/products/Soothing_Cleanser.jpg?v=1680592183', step: 'Step 1 · Cleanse' },
      { id: 55, name: 'Balancing Toner', price: 36, image: 'https://cdn.shopify.com/s/files/1/0565/2905/9975/products/Balancing_Toner.png?v=1679734154', step: 'Step 2 · Tone' },
      { id: 61, name: 'Hyper-C Serum', price: 82, image: 'https://cdn.shopify.com/s/files/1/0565/2905/9975/products/Hyper-C-15ml.png?v=1679918374', step: 'Step 3 · Treat' },
      { id: 59, name: 'Hyper-Lift Serum', price: 80, image: 'https://cdn.shopify.com/s/files/1/0565/2905/9975/products/Hyper-Lift-15ml.png?v=1679916460', step: 'Step 4 · Firm' },
      { id: 57, name: 'SuperHeal O-Live Gel', price: 149, image: 'https://cdn.shopify.com/s/files/1/0034/6207/0342/products/Olive-Gel-30ml.jpg?v=1647617411', step: 'Step 5 · Moisturize' },
    ],
  },
  {
    title: 'Acne Routine',
    subtitle: 'Clear blemishes and prevent breakouts with targeted serums and gentle hydration.',
    color: '#4a7c59',
    borderColor: '#8ab89a',
    bgColor: '#f2f8f4',
    products: [
      { id: 47, name: 'Soothing Cleanser', price: 36, image: 'https://cdn.shopify.com/s/files/1/0565/2905/9975/products/Soothing_Cleanser.jpg?v=1680592183', step: 'Step 1 · Cleanse' },
      { id: 55, name: 'Balancing Toner', price: 36, image: 'https://cdn.shopify.com/s/files/1/0565/2905/9975/products/Balancing_Toner.png?v=1679734154', step: 'Step 2 · Tone' },
      { id: 33, name: 'Active Advanced Serum', price: 144, image: 'https://cdn.shopify.com/s/files/1/0034/6207/0342/products/Active-Advanced-30ml.jpg?v=1680361033', step: 'Step 3 · Treat' },
      { id: 57, name: 'SuperHeal O-Live Gel', price: 149, image: 'https://cdn.shopify.com/s/files/1/0034/6207/0342/products/Olive-Gel-30ml.jpg?v=1647617411', step: 'Step 4 · Moisturize' },
    ],
  },
  {
    title: 'Dry Skin Routine',
    subtitle: 'Replenish moisture and strengthen your skin barrier with hyaluronic acid and vitamin B5.',
    color: '#5a7fa8',
    borderColor: '#94b8d8',
    bgColor: '#f0f5fa',
    products: [
      { id: 47, name: 'Soothing Cleanser', price: 36, image: 'https://cdn.shopify.com/s/files/1/0565/2905/9975/products/Soothing_Cleanser.jpg?v=1680592183', step: 'Step 1 · Cleanse' },
      { id: 55, name: 'Balancing Toner', price: 36, image: 'https://cdn.shopify.com/s/files/1/0565/2905/9975/products/Balancing_Toner.png?v=1679734154', step: 'Step 2 · Tone' },
      { id: 53, name: 'B5 Gel', price: 44, image: 'https://cdn.shopify.com/s/files/1/0034/6207/0342/products/B5-Gel-30ml.jpg?v=1647617080', step: 'Step 3 · Hydrate' },
      { id: 57, name: 'SuperHeal O-Live Gel', price: 149, image: 'https://cdn.shopify.com/s/files/1/0034/6207/0342/products/Olive-Gel-30ml.jpg?v=1647617411', step: 'Step 4 · Moisturize' },
    ],
  },
  {
    title: 'Hyperpigmentation Routine',
    subtitle: 'Even out skin tone, fade dark spots, and restore luminosity with brightening actives.',
    color: '#8a5c8a',
    borderColor: '#c094c0',
    bgColor: '#f8f2f8',
    products: [
      { id: 47, name: 'Soothing Cleanser', price: 36, image: 'https://cdn.shopify.com/s/files/1/0565/2905/9975/products/Soothing_Cleanser.jpg?v=1680592183', step: 'Step 1 · Cleanse' },
      { id: 55, name: 'Balancing Toner', price: 36, image: 'https://cdn.shopify.com/s/files/1/0565/2905/9975/products/Balancing_Toner.png?v=1679734154', step: 'Step 2 · Tone' },
      { id: 58, name: 'Selenium in C Serum', price: 168, image: 'https://cdn.shopify.com/s/files/1/0034/6207/0342/products/Selenium-in-C-Serum-30ml.jpg?v=1647617345', step: 'Step 3 · Brighten' },
      { id: 60, name: 'Hyper-White Serum', price: 75, image: 'https://cdn.shopify.com/s/files/1/0565/2905/9975/products/Hyper-White-15ml.png?v=1679916536', step: 'Step 4 · Correct' },
      { id: 57, name: 'SuperHeal O-Live Gel', price: 149, image: 'https://cdn.shopify.com/s/files/1/0034/6207/0342/products/Olive-Gel-30ml.jpg?v=1647617411', step: 'Step 5 · Moisturize' },
    ],
  },
  {
    title: 'Eye Care',
    subtitle: 'Target crow\'s feet, dark circles, and fine lines around the delicate eye area.',
    color: '#7a6b5a',
    borderColor: '#b8a890',
    bgColor: '#f8f5f0',
    products: [
      { id: 0, name: 'Eye Firming Cream', price: 0, image: '', step: 'Coming Soon' },
    ],
  },
  {
    title: 'Hair Care',
    subtitle: 'Restore volume and vitality from within with collagen-boosting nutrition.',
    color: '#6a7a5a',
    borderColor: '#a0b088',
    bgColor: '#f4f7f0',
    products: [
      { id: 102, name: 'Flawless Beauty Collagen Generator', price: 56.99, image: 'https://cdn.shopify.com/s/files/1/0565/2905/9975/products/FlawlessBeauty_REGBIO_BIRCJON.png?v=1679905851', step: 'Daily Supplement' },
    ],
  },
];

function RoutineCard({ routine }: { routine: Routine }) {
  const total = routine.products.reduce((sum, p) => sum + p.price, 0);

  return (
    <div
      style={{
        border: `1px solid ${routine.borderColor}`,
        borderRadius: '16px',
        overflow: 'hidden',
        background: 'var(--white)',
        marginBottom: '40px',
      }}
    >
      <div
        style={{
          background: routine.bgColor,
          padding: '32px 36px 24px',
          borderBottom: `1px solid ${routine.borderColor}`,
        }}
      >
        <h3
          style={{
            fontFamily: "'Playfair Display', serif",
            fontSize: '26px',
            fontWeight: 600,
            color: routine.color,
            margin: '0 0 8px',
          }}
        >
          {routine.title}
        </h3>
        <p
          style={{
            fontFamily: "'Karla', sans-serif",
            fontSize: '14px',
            color: 'var(--muted)',
            margin: 0,
            lineHeight: 1.6,
            maxWidth: '600px',
          }}
        >
          {routine.subtitle}
        </p>
      </div>

      <div style={{ padding: '28px 36px 32px' }}>
        <div
          style={{
            display: 'flex',
            gap: '16px',
            overflowX: 'auto',
            paddingBottom: '8px',
          }}
        >
          {routine.products.map((product, idx) => (
            <div
              key={idx}
              style={{
                minWidth: '150px',
                maxWidth: '150px',
                textAlign: 'center',
                position: 'relative',
                flex: '0 0 150px',
              }}
            >
              {idx < routine.products.length - 1 && (
                <div
                  style={{
                    position: 'absolute',
                    right: '-14px',
                    top: '50px',
                    fontSize: '18px',
                    color: routine.borderColor,
                    fontWeight: 700,
                  }}
                >
                  →
                </div>
              )}
              <div
                style={{
                  fontFamily: "'Karla', sans-serif",
                  fontSize: '11px',
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  letterSpacing: '1px',
                  color: routine.color,
                  marginBottom: '10px',
                }}
              >
                {product.step}
              </div>
              <div
                style={{
                  width: '110px',
                  height: '110px',
                  margin: '0 auto 12px',
                  borderRadius: '12px',
                  overflow: 'hidden',
                  background: 'var(--cream)',
                  border: '1px solid var(--border)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {product.image ? (
                  <img
                    src={product.image}
                    alt={product.name}
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                    }}
                  />
                ) : (
                  <span style={{ fontSize: '32px', opacity: 0.3 }}>🧴</span>
                )}
              </div>
              <div
                style={{
                  fontFamily: "'Karla', sans-serif",
                  fontSize: '13px',
                  fontWeight: 500,
                  color: 'var(--text)',
                  lineHeight: 1.3,
                  marginBottom: '4px',
                }}
              >
                {product.name}
              </div>
              {product.price > 0 && (
                <div
                  style={{
                    fontFamily: "'Inter', sans-serif",
                    fontSize: '14px',
                    fontWeight: 600,
                    color: 'var(--gold)',
                  }}
                >
                  ${product.price.toFixed(2)}
                </div>
              )}
            </div>
          ))}
        </div>

        {total > 0 && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginTop: '24px',
              paddingTop: '20px',
              borderTop: '1px solid var(--border)',
            }}
          >
            <div>
              <span
                style={{
                  fontFamily: "'Karla', sans-serif",
                  fontSize: '13px',
                  color: 'var(--muted)',
                }}
              >
                Complete routine
              </span>
              <span
                style={{
                  fontFamily: "'Inter', sans-serif",
                  fontSize: '18px',
                  fontWeight: 700,
                  color: 'var(--text)',
                  marginLeft: '12px',
                }}
              >
                ${total.toFixed(2)}
              </span>
            </div>
            <button
              style={{
                fontFamily: "'Karla', sans-serif",
                fontSize: '13px',
                fontWeight: 600,
                letterSpacing: '1px',
                textTransform: 'uppercase',
                background: routine.color,
                color: 'var(--white)',
                border: 'none',
                borderRadius: '6px',
                padding: '12px 28px',
                cursor: 'pointer',
              }}
            >
              Add Routine to Cart
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function RoutineNav() {
  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: '10px',
        justifyContent: 'center',
        marginBottom: '40px',
      }}
    >
      {routines.map((r, idx) => (
        <a
          key={idx}
          href={`#routine-${idx}`}
          style={{
            display: 'inline-block',
            padding: '10px 20px',
            border: `1px solid ${r.borderColor}`,
            borderRadius: '24px',
            fontFamily: "'Karla', sans-serif",
            fontSize: '13px',
            fontWeight: 500,
            color: r.color,
            textDecoration: 'none',
            background: r.bgColor,
            transition: 'all .2s',
            whiteSpace: 'nowrap',
          }}
        >
          {r.title}
        </a>
      ))}
    </div>
  );
}

export function SkincareRoutines() {
  return (
    <div
      style={{
        background: 'var(--cream)',
        minHeight: '100vh',
        fontFamily: "'Karla', sans-serif",
      }}
    >
      <div
        style={{
          background: 'linear-gradient(135deg, #f5f0e8 0%, #faf8f5 50%, #f0ece4 100%)',
          textAlign: 'center',
          padding: '56px 24px 40px',
          borderBottom: '1px solid var(--border)',
        }}
      >
        <h2
          style={{
            fontFamily: "'Playfair Display', serif",
            fontSize: '38px',
            fontWeight: 600,
            color: 'var(--text)',
            margin: '0 0 12px',
          }}
        >
          Skin & Beauty
        </h2>
        <p
          style={{
            fontFamily: "'Karla', sans-serif",
            fontSize: '16px',
            color: 'var(--muted)',
            margin: '0 auto',
            maxWidth: '560px',
            lineHeight: 1.6,
          }}
        >
          Doctor-curated skincare routines tailored to your skin's needs. Each routine is designed to work as a complete system for real results.
        </p>
      </div>

      <div style={{ maxWidth: '900px', margin: '0 auto', padding: '40px 24px 60px' }}>
        <RoutineNav />

        {routines.map((routine, idx) => (
          <div key={idx} id={`routine-${idx}`} style={{ scrollMarginTop: '20px' }}>
            <RoutineCard routine={routine} />
          </div>
        ))}
      </div>
    </div>
  );
}
