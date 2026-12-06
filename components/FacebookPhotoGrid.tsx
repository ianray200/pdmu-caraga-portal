'use client';

interface FacebookPhotoGridProps {
  photos: string[];
  altPrefix?: string;
}

export default function FacebookPhotoGrid({
  photos,
  altPrefix = 'Activity photo',
}: FacebookPhotoGridProps) {
  const validPhotos = Array.isArray(photos) ? photos.filter(Boolean) : [];
  if (validPhotos.length === 0) return null;

  const count = validPhotos.length;

  // 1 PHOTO: Full cover display
  if (count === 1) {
    return (
      <div className="w-full h-64 sm:h-72 bg-slate-100 overflow-hidden">
        <img
          src={validPhotos[0]}
          alt={`${altPrefix} 1`}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  // 2 PHOTOS: Side-by-side (50% / 50%)
  if (count === 2) {
    return (
      <div className="grid grid-cols-2 gap-0.5 w-full h-64 sm:h-72 bg-slate-200 overflow-hidden">
        <div className="w-full h-full overflow-hidden bg-slate-100">
          <img
            src={validPhotos[0]}
            alt={`${altPrefix} 1`}
            className="w-full h-full object-cover"
          />
        </div>
        <div className="w-full h-full overflow-hidden bg-slate-100">
          <img
            src={validPhotos[1]}
            alt={`${altPrefix} 2`}
            className="w-full h-full object-cover"
          />
        </div>
      </div>
    );
  }

  // 3 PHOTOS: 1 Big Left (2 cols) + 2 Stacked Right
  if (count === 3) {
    return (
      <div className="grid grid-cols-3 gap-0.5 w-full h-64 sm:h-72 bg-slate-200 overflow-hidden">
        <div className="col-span-2 h-full overflow-hidden bg-slate-100">
          <img
            src={validPhotos[0]}
            alt={`${altPrefix} 1`}
            className="w-full h-full object-cover"
          />
        </div>
        <div className="grid grid-rows-2 gap-0.5 h-full">
          <div className="w-full h-full overflow-hidden bg-slate-100">
            <img
              src={validPhotos[1]}
              alt={`${altPrefix} 2`}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="w-full h-full overflow-hidden bg-slate-100">
            <img
              src={validPhotos[2]}
              alt={`${altPrefix} 3`}
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </div>
    );
  }

  // 4+ PHOTOS: 1 Big Left + 2 Right (naay +X overlay sa 3rd slot)
  const extraCount = count - 3;

  return (
    <div className="grid grid-cols-3 gap-0.5 w-full h-64 sm:h-72 bg-slate-200 overflow-hidden">
      <div className="col-span-2 h-full overflow-hidden bg-slate-100">
        <img
          src={validPhotos[0]}
          alt={`${altPrefix} 1`}
          className="w-full h-full object-cover"
        />
      </div>

      <div className="grid grid-rows-2 gap-0.5 h-full">
        <div className="w-full h-full overflow-hidden bg-slate-100">
          <img
            src={validPhotos[1]}
            alt={`${altPrefix} 2`}
            className="w-full h-full object-cover"
          />
        </div>

        <div className="relative w-full h-full overflow-hidden bg-slate-100">
          <img
            src={validPhotos[2]}
            alt={`${altPrefix} 3`}
            className="w-full h-full object-cover"
          />
          {extraCount > 0 && (
            <div className="absolute inset-0 bg-slate-950/65 flex items-center justify-center">
              <span className="text-white text-xl font-black tracking-tight">
                +{extraCount}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
