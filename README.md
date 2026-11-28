# Restaurant Management System (v2)

Teen alag applications + ek backend API:

| Folder | Kya hai | Port |
|---|---|---|
| `backend/` | Node/Express + MongoDB + Socket.IO API | 5000 |
| `management-app/` | Staff software: Owner, Manager, POS, Kitchen, Waiter, Rider, Tables & QR, Menu, Delivery Control, Inventory, Purchasing, Payments/COD, Reviews, Reports, Staff, Settings | 3000 |
| `website-app/` | Customer website (menu, cart, checkout, order tracking, reviews, reservations) | 3001 |
| `qr-app/` | Table QR ordering (menu, orders, live bill, call waiter, reviews) | 3002 |

## Chalane ka tareeqa

```bash
# 1) Backend
cd backend
cp .env.example .env         # JWT_SECRET zaroor set karein (production mein lazmi)
npm install
npm run dev                  # http://localhost:5000  (pehli dafa demo data seed hota hai)

# 2) Teeno frontends (alag alag terminal)
cd management-app && npm install && npm run dev   # http://localhost:3000
cd website-app    && npm install && npm run dev   # http://localhost:3001
cd qr-app         && npm install && npm run dev   # http://localhost:3002
```

MongoDB local chalna chahiye (`mongodb://127.0.0.1:27017/restaurant_management_db`) ya `MONGODB_URI` set karein.

Demo logins (seed): `owner@restaurant.com / Owner123!`, `manager@restaurant.com / Manager123!`,
`cashier@restaurant.com / Cashier123!`, `chef@restaurant.com / Kitchen123!`,
`waiter@restaurant.com / Waiter123!`, `rider@restaurant.com / Rider123!`
Customer (website `/login`): `customer@restaurant.com / Customer123!`
**Production se pehle ye passwords badal dein** aur login pages ke auto-fill buttons band karne ke liye `VITE_AUTOFILL_LOGIN=false` set karein (management-app aur website-app).

### QR codes kaise banayein / test karein
1. Management app → **Tables & QR Codes** (sidebar). Wahan table add karein (ya "Add several"), QR foran nazar aata hai - ye **browser mein khud generate hota hai, internet ki zaroorat nahi**.
2. **Print** / **Print all QR codes** se sheet print karein, ya **Download SVG**.
3. Mobile par scan karne ke liye QR ka address `localhost` nahi hona chahiye. Isi page par "Where do your QR codes point?" mein apne computer ka IP likhein, e.g. `http://192.168.1.10:3002`, aur Save karein (teeno apps LAN par `host: true` ke saath chalte hain). Production mein apna domain likhein.
4. QR app (`qr-app`) chal rahi honi chahiye (port 3002). Link kholein to table ka menu aata hai.

## Deployment (alag alag domains)
- Har frontend mein `.env` mein `VITE_API_URL=https://api.yourdomain.com` set karein.
- Backend `.env` mein `CORS_ORIGINS=https://admin..., https://www..., https://order...` set karein.
- Management app mein `VITE_WEBSITE_URL` aur `VITE_QR_URL` (QR codes ka link isi se banta hai).
- `NODE_ENV=production`, aur `JWT_SECRET` (kam az kam 24 characters).

## Is version mein kya naya hai
Dekhein `CHANGES.md`.

## Ek hi Vercel project mein deploy (recommended quick setup)
Repo root par `vercel.json` + `api/index.js` maujood hain, to poora system ek hi Vercel project mein chalta hai:

| URL | Kya |
|---|---|
| `/` | Customer website |
| `/admin` | Staff / management app |
| `/qr/table/<token>` | QR table ordering |
| `/api/...` | Express API (Vercel serverless function) |

Vercel mein repo import karein (Root Directory = repo root, Framework = Other) aur ye Environment Variables dalein:
- `MONGODB_URI` - MongoDB Atlas connection string (zaroori)
- `JWT_SECRET` - kam az kam 24 random characters (zaroori)
- `NODE_ENV=production`
- `VITE_AUTOFILL_LOGIN=false` (demo auto-fill buttons band)

Limitations on Vercel serverless: Socket.IO live updates nahi chalte (pages refresh/poll se update hote hain), upload ki hui images `/tmp` mein jati hain (restart par ud jati hain), aur delivery auto-assign ka 5-second scheduler nahi chalta.
Poora real-time chahiye to backend ko Render/Railway par alag chalayein.
