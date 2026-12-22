import { ImageResponse } from 'next/og';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#061534',
          color: '#ffffff',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ fontSize: 56, fontWeight: 800 }}>PDMU Webportal</div>
        <div style={{ fontSize: 30, color: '#fbbf24', marginTop: 14 }}>
          DILG Caraga Region XIII
        </div>
      </div>
    ),
    { ...size }
  );
}
