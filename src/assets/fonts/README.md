# Vendored fonts

Pretendard Variable and Geist Mono (SIL Open Font License 1.1) come from
Qufox Design. See `pretendard-LICENSE` and `geist-mono-LICENSE` here.
`pnpm sync:design` copies the subsets and rewrites their relative paths for
the flat font route. Browsers load only the subsets used by a page.
