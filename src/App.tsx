const BAND_BG_LOGO_URL =
  'https://www.coldblooded.sk/user/documents/upload/IMG_20260517_202059.png'

const backgroundLayer = (
  <div
    aria-hidden="true"
    style={{
      position: 'fixed',
      inset: 0,
      zIndex: 0,
      pointerEvents: 'none',
      backgroundColor: '#0A0A0C',
      backgroundImage: `url("${BAND_BG_LOGO_URL}")`,
      backgroundSize: 'min(92vw, 560px) auto',
      backgroundPosition: 'center 62%',
      backgroundRepeat: 'no-repeat',
      opacity: 0.58,
      mixBlendMode: 'lighten',
      WebkitMaskImage:
        'radial-gradient(ellipse 74% 58% at 50% 62%, #000 45%, transparent 96%)',
      maskImage:
        'radial-gradient(ellipse 74% 58% at 50% 62%, #000 45%, transparent 96%)',
    }}
  />
)
