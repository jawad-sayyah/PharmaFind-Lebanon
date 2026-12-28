interface FooterProps {
  onNavigate: (path: string) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  return (
    <footer className="bg-white border-t border-slate-200 mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 text-sm text-slate-600">
        <div>
          <p className="font-semibold text-slate-900">PharmaFind Lebanon</p>
          <p className="mt-1 text-xs text-slate-500 max-w-2xl">
            In-pharmacy pickup reservations only. No online payments, no delivery, and no medical
            advice or diagnosis. Always consult a licensed physician or pharmacist.
          </p>
        </div>
        <div className="flex items-center gap-6 text-xs font-medium text-slate-600 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="hover:text-slate-900 cursor-pointer"
          >
            Medicine Catalog
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/map')}
            className="hover:text-slate-900 cursor-pointer"
          >
            Pharmacy Map
          </button>
          <a href="/api/docs" target="_blank" rel="noreferrer" className="hover:text-slate-900">
            API Reference
          </a>
        </div>
      </div>
    </footer>
  );
}
