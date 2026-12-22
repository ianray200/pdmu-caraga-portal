import { ImageResponse } from 'next/og';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function OpenGraphImage() {
  let logoSrc: string | null = null;

  try {
    const res = await fetch('https://www.pdmu13.com/logo/pdmu-logo.png', {
      cache: 'no-store',
    });
    if (res.ok) {
      const buf = await res.arrayBuffer();
      const base64 = Buffer.from(buf).toString('base64');
      logoSrc = `data:image/png;base64,${base64}`;
    }
  } catch {
    logoSrc = null;
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'flex-start',
          padding: '0 72px',
          background: 'linear-gradient(135deg, #061534 0%, #0d2558 100%)',
          color: '#ffffff',
          fontFamily: 'sans-serif',
          gap: '44px',
        }}
      >
        <div
          style={{
            width: '230px',
            height: '230px',
            borderRadius: '28px',
            background: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '18px',
            flexShrink: 0,
            border: '4px solid #f59e0b',
          }}
        >
          {logoSrc ? (
            <img
              src={logoSrc}
              alt="PDMU Logo"
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'contain',
              }}
            />
          ) : (
            <div
              style={{
                fontSize: '42px',
                fontWeight: 900,
                color: '#061534',
              }}
            >
              PDMU
            </div>
          )}
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <div
            style={{
              fontSize: '18px',
              fontWeight: 800,
              letterSpacing: '2px',
              color: '#fbbf24',
              textTransform: 'uppercase',
              marginBottom: '12px',
            }}
          >
            DILG Programs &amp; Initiatives
          </div>
          <div
            style={{
              fontSize: '58px',
              fontWeight: 900,
              lineHeight: 1.08,
            }}
          >
            PDMU Webportal
          </div>
          <div
            style={{
              fontSize: '30px',
              fontWeight: 600,
              color: '#cbd5e1',
              marginTop: '14px',
            }}
          >
            DILG Caraga Region XIII
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
