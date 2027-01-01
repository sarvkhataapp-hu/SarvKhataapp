const SOCIAL_LINKS = [
  {
    name: 'X (Twitter)',
    href: 'https://x.com/SarvKhata',
    label: 'Follow SarvKhata on X (Twitter)',
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden="true">
        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
      </svg>
    ),
  },
  {
    name: 'Instagram',
    href: 'https://www.instagram.com/sarvkhata',
    label: 'Follow SarvKhata on Instagram',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
        <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
        <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
        <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
      </svg>
    ),
  },
  {
    name: 'Facebook',
    href: 'https://www.facebook.com/share/1FpJAXv2jM/',
    label: 'Follow SarvKhata on Facebook',
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden="true">
        <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z" />
      </svg>
    ),
  },
  {
    name: 'YouTube',
    href: 'https://www.youtube.com/channel/UC6IMQe2P_4DrzzpuSU6Asrw',
    label: 'Subscribe to SarvKhata on YouTube',
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden="true">
        <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
      </svg>
    ),
  },
];

export default function Footer() {
  return (
    <footer className="mt-6 pt-4 border-t border-slate-200/80 text-center space-y-3">
      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
        Follow Us
      </p>

      {/* Flexible row: easy to add LinkedIn or Product Hunt badge later */}
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        {SOCIAL_LINKS.map((item) => (
          <a
            key={item.name}
            href={item.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={item.label}
            title={item.name}
            className="h-9 w-9 rounded-xl border border-slate-200 bg-white text-slate-600 flex items-center justify-center transition hover:text-orange-600 hover:border-orange-200 hover:bg-orange-50 shadow-2xs"
          >
            {item.icon}
          </a>
        ))}
        {/* Future slot: LinkedIn icon & Product Hunt badge */}
      </div>

      <p className="text-[11px] text-slate-400">
        © {new Date().getFullYear()} SarvKhata
      </p>
    </footer>
  );
}

