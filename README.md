# Alumni Nexus

Alumni Nexus is a college alumni-student collaboration platform built with React + Vite on the frontend and Express + MongoDB on the backend.

## Stack

- Frontend: React, Vite, React Router, Axios, Tailwind-compatible utility classes
- Backend: Node.js, Express, Mongoose, JWT, bcryptjs
- Database: MongoDB

## Project structure

- `client/` — React frontend
- `server/` — Express backend and MongoDB model layer

## Setup

### 1) Install dependencies

```bash
cd client && npm install
cd ../server && npm install
```

### 2) Configure environment variables

Copy the examples before running locally:

```bash
cp client/.env.example client/.env
cp server/.env.example server/.env
```

Then update values as needed.

Required variables:

- Client: `VITE_API_BASE_URL=http://localhost:8080`, `VITE_GOOGLE_CLIENT_ID`
- Server: `PORT=8080`, `MONGODB_URI=mongodb://127.0.0.1:27017/alumni-nexus`, `JWT_SECRET=replace_with_a_secure_secret`, `GOOGLE_CLIENT_ID`, `IMAGEKIT_PUBLIC_KEY`, `IMAGEKIT_PRIVATE_KEY`

Set `VITE_GOOGLE_CLIENT_ID` in `client/.env` and `GOOGLE_CLIENT_ID` in
`server/.env` to the same Google OAuth Web client ID. In Google Cloud Console,
open **APIs & Services → Credentials**, edit that OAuth 2.0 Client ID, and add
`http://localhost:5173` under **Authorized JavaScript origins** for local
development. If Vite starts on another port (for example, `5174`), add that
origin too. Add your deployed site's origin there as well when deploying.
Origins contain only the scheme, host, and optional port (no path). This app
uses Google Identity Services to return a credential to the frontend, which
then sends it to `/api/auth/google`; it does not use an OAuth redirect URI.
Restart both development servers after changing environment variables.

## Deploy on Render

Deploy `server/` as a Web Service and `client/` as a Static Site. Set these
service values in Render (do not commit production values to `.env` files):

**Backend Web Service**

- Root directory: `server`
- Build command: `npm install`
- Start command: `npm start`
- `NODE_ENV=production`
- `CLIENT_URL=https://alumni-nexus-2xuc.onrender.com`
- `MONGODB_URI=<your MongoDB connection string>`
- `JWT_SECRET=<a long, random secret>`
- `GOOGLE_CLIENT_ID=<the Google OAuth Web client ID>`
- Keep `IMAGEKIT_PUBLIC_KEY`, `IMAGEKIT_PRIVATE_KEY`, and
  `IMAGEKIT_URL_ENDPOINT` configured if image uploads are enabled.
- Configure the `RAZORPAY_*` variables and `MENTORSHIP_FEE_INR` if payment
  endpoints are enabled. Render supplies `PORT`.

The backend connects to MongoDB before it starts listening. In production it
requires `MONGODB_URI` and `JWT_SECRET`; it will not silently use local
development fallbacks.

**Frontend Static Site**

- Root directory: `client`
- Build command: `npm install && npm run build`
- Publish directory: `dist`
- `VITE_API_BASE_URL=https://alumni-nexus-server.onrender.com`
- `VITE_GOOGLE_CLIENT_ID=<the same Google OAuth Web client ID as the backend>`

`VITE_API_BASE_URL` is the backend origin only (no `/api` suffix). Vite embeds
it at build time, so add/update the variable in the Render frontend service and
trigger a new deploy after changing it. Local development continues to use
`http://localhost:8080` when this variable is omitted in development.

In Google Cloud Console, add these **Authorized JavaScript origins** to the
same OAuth Web client:

- `http://localhost:5173`
- `https://alumni-nexus-2xuc.onrender.com`

No **Authorized redirect URI** is used by this credential-based flow. The
backend CORS allowlist includes the deployed frontend origin,
`http://localhost:5173`, and any additional origins listed in `CLIENT_URL`.

## Run locally

### Frontend

```bash
cd client
npm run dev
```

### Backend

```bash
cd server
npm start
```

## Features currently implemented

- Landing page
- Login and signup screens
- Student, alumni, and admin role support in the auth flow
- Role-based dashboard route protection
- Alumni mentorship sessions and student bookings (session prices are informational; no payment processing is implemented)
- MongoDB connection helper and server route setup
- User registration and login API flow
- Review submission API and model
- College-scoped community posts with ImageKit image uploads, likes, comments, and follows
- Frontend build validation

## Notes

Student and alumni accounts must be verified before publishing community posts. Feed, like, comment, and follow data is scoped to the signed-in user's college.

## Community feature testing

1. Configure MongoDB, JWT, and the ImageKit public/private keys in `server/.env`, then run the frontend and backend.
2. Sign in as a verified student or alumni and open `/community`. Unverified accounts can view the feed but cannot publish.
3. Publish text-only, image-only, and text-plus-image posts. Confirm image previews, removal, and image uploads work; try an unsupported file type and a file larger than 5 MB.
4. Like and unlike a post, refresh the page, and confirm the selected state and count persist.
5. Add a comment, refresh, then delete it as its author. Also confirm the post author can moderate a comment.
6. Follow an alumni from a student account, then unfollow. Alumni can follow students and alumni. Refresh the feed and confirm follow status and follower counts persist; self-follow and student-to-student follows are rejected.
7. Verify pagination by creating enough posts to use **Load more**.

## Mentorship session workflow

Alumni can create, edit, publish, and manage sessions at `/alumni/sessions`.
Students can browse published sessions at `/student/sessions`, submit booking
requests, and track their status at `/student/bookings`. Alumni review requests,
confirm or reject them, and share meeting links at `/alumni/bookings`. Booking
requests begin as `Pending`; accepted requests become `Confirmed`.

The session and booking APIs are mounted at `/api/sessions` and `/api/bookings`.
Session prices are stored for display only. This feature does not create payment
orders, collect payment details, or connect to a payment gateway.

Community API routes are available under both `/api/community/posts` and `/api/posts`. Follow routes are available under `/api/community/users/:userId` and `/api/users/:userId`.

## Verification commands

```bash
cd client && npm run build
cd server && npm start
```

## External requirements still needed

- A MongoDB instance for persistent storage
- JWT secret in `.env`
- ImageKit account credentials in `.env` for profile and community image uploads
- Email provider for production workflows
- Optional admin bootstrap workflow for privileged accounts
