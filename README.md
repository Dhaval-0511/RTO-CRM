# RTO Work CRM

Setup (needs Node 20+):

    cd server && npm install && npm run migrate   # creates tables in Neon + admin user
    cd ../client && npm install && npm run build  # builds the UI
    cd ../server && npm run dev                   # http://localhost:3000 serves API + UI

Dev UI with hot reload: `cd client && npm run dev` (http://localhost:5173, proxies /api to :3000).
Admin login: ADMIN_EMAIL / ADMIN_PASSWORD from server/.env. Change the password after first sign-in.
Production: `cd server && npm run build && NODE_ENV=production npm start`.
