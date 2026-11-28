# Kya kya add / fix hua

## Security
- JWT secret ab hard-coded nahi: production mein `JWT_SECRET` ke baghair server start nahi hota; dev mein random secret.
- `.env` zip se hata diya; `.env.example` + `.gitignore` add.
- Login: rate limit, 5 galat attempts par 15 min lock, har login/fail audit log mein; forgot/reset password (dev mein token response mein aata hai - email provider abhi connect nahi).
- Rider ab sirf apni hi delivery offer accept/reject ya status update kar sakta hai (pehle koi bhi rider kar sakta tha).
- `PATCH /auth/users/:id/shift`: sirf apni shift ya owner/manager.
- Order list/detail role ke hisaab se filter (kitchen/waiter/rider ko sirf apna data).
- Order status transitions + role validation; `PATCH /tables/:id` mein sirf allowed fields.
- Tracking token ab DB mein SHA-256 hash; customer ko raw token sirf ek dafa milta hai.
- QR: invalid / revoked / expired alag errors, session expiry (8h), guest session token zaroori, bill sirf apni session ki.
- Socket.IO: role/user rooms ab JWT se (client role claim nahi kar sakta); customers ko sirf apne table/order ka room.
- CORS allow-list, security headers, global + route-wise rate limits, regex-escape in searches, review image magic-byte validation.
- Production build mein demo role-switcher compile-out; credentials code mein nahi.

## SRS features
- **Reviews & ratings** (item + overall feedback), verified purchase, photos, edit/delete, helpful votes, spam flag, manager reply, moderation, stats/trends/top & lowest items.
- **Suppliers & purchasing**: supplier CRUD, PO (approval optional), partial receiving, weighted-average costing, invoices, supplier payments, purchase returns, supplier payable report, stock valuation.
- **Inventory**: atomic deduction/reversal (double deduction nahi), negative-stock policy (block ya alert), wastage/adjustment validation, inventory report.
- **Payments**: Payment records, split cash+card, change, refunds (cashier limit par manager approval), PDF receipts, shift totals ab real tender records se.
- **COD**: rider collect → manager handover → reconcile (discrepancy note ke saath); delivery par auto-reconcile band.
- **Delivery**: timeout scheduler, retry next rider, max attempts, zone-aware eligibility, reassign reason, optional delivery OTP, delivery report (on-time %, response time, per-rider).
- **Management**: staff CRUD/deactivate, settings editor (hours, tax, zones, rules), reservations, expenses edit/delete, audit log viewer, CSV/Excel exports, reports.
- **Website**: server-side price quote, opening-hours / min-order / zone validation, public reservation request, My Orders (device based).

## Update 2 (QR + missing panels)
- **Tables & QR Codes panel** (naya): table add/edit/remove, "Add several", QR dekhna/print/download/copy link, QR regenerate (purana revoke), live session dikhana + close, QR ka public address (LAN IP/domain) setting.
- **Menu Management panel** (naya): categories + dishes CRUD, photo upload, sizes, add-ons, allergens, available/sold-out, featured, remove (history safe).
- **Delivery Control panel** (naya): live deliveries, unassigned queue, riders/shift/workload, manual assign/reassign (reason ke saath), branch-wide history, per-order assignment audit.
- **Website**: Search results, Category listing, Payment result pages; sold-out dishes "Sold out today" dikhate hain.
- Vite dev servers ab LAN par chalte hain (`host: true`) taake mobile se QR test ho sake.

## Update 3 (auto password, customer login, dine-in QR payment)
- **Auto Password (login pages)**: Staff login (Owner, Manager, Cashier, KDS/Kitchen, Waiter, Rider) par role button dabate hi email + password khud bhar jaate hain (+ show/hide password). Customer login par "Auto-fill customer login". Production mein `VITE_AUTOFILL_LOGIN=false` set karein (aur seeded passwords badlein).
- **Customer login/signup (website)**: `/login` page (Sign in / Sign up, "Auto-generate strong password"), navbar mein Sign in, My Orders mein account orders, checkout mein name/phone/address auto-fill. Guest checkout pehle jaisa chalta hai. Demo customer: `customer@restaurant.com / Customer123!`. Backend: `Customer` model, `/public/customer/register|login`, `/customer/me|orders` (customer token staff routes par kaam nahi karta).
- **Dine-in QR payment**: QR app ke **Bill** tab par ab 2 option: **Pay online** ya **Pay with cash**.
  - Online: payment foran successful, slip par **PAYMENT SUCCESS watermark**, Print/Save option, table settle.
  - Cash: bill waiter + cashier ko chala jata hai (notification + service request). Cashier POS ke upar **"Cash bills" strip** mein table ka bill auto-fill hota hai (items, total, cash received = bill, change). "Collect & Settle" par payment record hoti hai, table free hota hai, aur customer ki slip par watermark aa jata hai. Cash pending ke dauran slip par "CASH PENDING" stamp hota hai.
  - PDF receipts par bhi paid hone par watermark.
  - Backend: `POST /public/qr/:token/pay-online`, `/pay-cash`, `GET /public/qr/:token/slip`, `GET /table-sessions/cash-requests`, `POST /table-sessions/:id/collect`.
  - Settle hone ke baad 30 min tak customer ko apni paid slip dikhti rehti hai.

## Jo abhi nahi hua / dhyan dein
- Online payment abhi bhi **demo gateway** hai (real JazzCash/Easypaisa/Stripe connect nahi); slip/watermark flow tayyar hai, sirf gateway call badalni hogi.
- Real online payment gateway (JazzCash/Easypaisa/Stripe) connect nahi - "Pay online" demo/simulated hai (settings se band kar sakte hain).
- Customer accounts/login nahi - guest checkout + device par orders list.
- Email/SMS provider nahi (reset password, notifications).
- Excel export CSV format mein hai (Excel mein seedha khulta hai); PDF sirf receipts ke liye.
- Is environment mein MongoDB aur `npm install` available nahi tha, is liye code syntax/import checks se verify hua, live end-to-end run nahi hua. Pehli dafa chalane par chhoti bugs mil sakti hain.

## Update 4 (stylish navbar + login-required ordering)
- **Navbar**: brand ka naya script/gradient look, links Cinzel font mein uppercase + gold animated underline, mobile menu bhi same style.
- **Add to cart**: sirf logged-in customer add kar sakta hai. Login nahi ho to `/login` par bhejta hai; login ke baad wapas usi page par aata hai aur chuna hua dish khud cart mein add ho jata hai.
- **Order confirm**: Cart se "Sign in to checkout", `/checkout` login ke baghair khulta hi nahi, aur backend `POST /public/website/orders` bhi bina login ke 401 (`LOGIN_REQUIRED`) deta hai.
- Login page se "Continue as guest" hata kar "Back to menu" kar diya.

## Update 5 (one theme everywhere + scroll animations + full responsive)
**Website**
- Scroll animation: sections, headings, cards, footer columns fade/slide in on scroll (auto, `components/ScrollEffects.jsx`); gold reading-progress bar; back-to-top button. "Reduce motion" setting respected.
- Phone fixes: no sideways scroll, mobile menu scrolls, order-tracking stepper fits small screens.

**All staff panels (management-app)** - website ki theme (ink + gold + Playfair/Cinzel fonts)
- `tailwind.config.js`: `slate` -> warm ink palette, `brand` -> gold, same fonts as website. Is se Owner, Manager, POS, KDS, Waiter, Rider, Inventory, Tables, Delivery, Menu, Purchasing, Finance, Reviews, Operations, Reports, Staff, Settings + login pages sab ek jaisi ho gayi.
- Shared UI (`components/ui.jsx`): cards, stat tiles, buttons (gold pill), tabs (scroll on phone), modals (bottom-sheet on phone), page headers.
- Sidebar: phone/tablet par slide-in drawer (hamburger, overlay, Esc/route change par band); desktop par open/close button (yaad rehta hai). Header mein current page ka naam.
- Page open animation + cards scroll-reveal; forms/tables phone par adjust; POS phone par stack hota hai.
**qr-app** pehle se website jaisi theme use karta hai (same config), us mein koi change nahi.

## Update 6 (deploy)
- Teeno frontends (`website-app`, `management-app`, `qr-app`) mein `vercel.json` add kiya (React Router ke liye: refresh/direct link par 404 nahi aayega).
- Deploy: backend -> Render/Railway + MongoDB Atlas, 3 frontends -> Vercel (alag alag projects, Root Directory = us app ka folder).

## Update 7 (navbar fix + icons instead of emojis)
- **Navbar**: lamba restaurant naam ab ek line mein (kat kar "..." aata hai, hover par poora naam), links `nowrap` hain, desktop menu 1280px+ par dikhta hai, us se chhoti screen par hamburger menu.
- **Emojis -> lucide icons** (website, qr-app, management-app): favicon, toast, review stars, photo button, payment/COD buttons, rider/staff role buttons, QR "call waiter/water/cutlery/bill" buttons, error screens, notifications (type ke hisaab se icon), print/open buttons, arrows. Backend logs aur seed badges se emoji hata diye.

## Update 8 (403 error fix)
- `GET /api/v1/delivery/my-assignments` sirf **rider** account ke liye hai, lekin Rider panel owner/manager ke liye bhi khul jata tha aur har 5 second baad 403 aata tha. Ab Rider panel sirf rider ke liye load/poll hota hai; owner/manager ko sidebar mein ye menu nahi dikhta (direct link par samjhane wala message aata hai). Socket listeners bhi sahi tarah cleanup hote hain.
