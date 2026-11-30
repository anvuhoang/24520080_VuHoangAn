# project-rules.md — Lab 5 · Exercise 1

> Stack: React 19 · Vite 7 · ES2024 · plain JSX (no TypeScript) · Express 5 · Mongoose 8.
> These rules are mandatory. Any generated code that breaks a rule is invalid and must be regenerated.

## 1. Banned Legacy APIs
1.1. Do not write class components. Use function components only.
1.2. Do not call `ReactDOM.render`.
1.3. Do not use `Component.defaultProps`. Use ES6 default parameters.
1.4. Do not write `import * as React from 'react'`. Use named imports (`import { useReducer } from 'react'`).
1.5. Do not read `event.keyCode`. Use `event.key` or `event.code`.
1.6. Do not call `window.alert`, `window.confirm`, or `window.prompt`. Render UI feedback in the DOM.
1.7. Do not import `react-ticker`, `@material-ui/core`, `styled-components`, or `firebase` v8 namespaced SDK.
1.8. Do not use `http://` external URLs.

## 2. Zero Div-Soup
2.1. Do not use `<div>` or `<span>` for structure.
2.2. Use semantic tags only: `<main>`, `<section>`, `<article>`, `<header>`, `<nav>`, `<dl>`/`<dt>`/`<dd>`, `<ul>`/`<li>`, `<figure>`, `<output>`, `<aside>`.
2.3. Render exactly one `<main>` and one `<h1>` per page.
2.4. Give every `<section>` and `<article>` a heading or `aria-label`.

## 3. Mounting & Components
3.1. Wrap root `<App />` in `<StrictMode>` with `createRoot` in `src/main.jsx` only.
3.2. Give every `<button>` an explicit `type` (`type="button"` or `type="submit"`).
3.3. Use stable database/entity IDs (`item._id` or `item.id`) as `key`; never use array index.

## 4. Styling & WCAG 2.2 AA
4.1. Use CSS Modules (`*.module.css`) and `:root` CSS Custom Properties (`var(--token)`) only; zero hardcoded hex colors in module CSS.
4.2. Do not use inline `style` attributes.
4.3. Mobile-first (`min-width` / `@container` queries); zero horizontal scroll from `375px` to `1440px`.
4.4. Every interactive control must meet at least `44px × 44px` (`2.75rem`) tap target.
4.5. All text/background pairs must meet `>= 4.5:1` contrast; borders & focus rings `>= 3.0:1`.
4.6. Respect `@media (prefers-reduced-motion: reduce)` for marquee/ticker animations.

## 5. Lab 5: Split Context, Pure Reducer & Zero-Effect Derived State
5.1. Split `AppStateContext` and `AppDispatchContext` so dispatch-only consumers (`ThemeToggle`) do not re-render on data/page/message updates.
5.2. `appReducer(state, action)` must be pure: no DOM calls, no `fetch`, no mutations.
5.3. Sync `document.documentElement.dataset.theme` in `useEffect([state.theme])`.
5.4. Compute `filtered`, `totalPages`, and `visibleItems` synchronously during render (or `useMemo`). Never copy paginated slices into state via `useEffect`.

## 6. Lab 5: 60fps Reels & Mongoose 8 Atomic `$inc`
6.1. Reels container uses `100dvh` (or bounded viewport height), `scroll-snap-type: y mandatory`, and `object-fit: cover`.
6.2. `ReelCard` uses `IntersectionObserver({ threshold: 0.75 })`, guards `video.play().catch(...)`, pauses offscreen, and disconnects on unmount.
6.3. Mongoose 8 models never use callbacks or `useNewUrlParser`/`useUnifiedTopology`.
6.4. Endorsements use atomic `findByIdAndUpdate(id, { $inc: { endorsements: 1 } }, { new: true, runValidators: true })`, never read-modify-write.

## 7. Lab 5: Real-Time WebSockets, Auth & Agentic WebMCP
7.1. `useRealtimeRoom` depends strictly on `[roomId, dispatch]` (never `[messages]`) and tears down with `channel.unbind_all()`, `client.unsubscribe(...)`, `client.disconnect()`.
7.2. All API/Pusher/Firebase keys come from `import.meta.env.VITE_*` or `process.env.*` — zero hardcoded secrets.
7.3. Use Firebase v10+ modular imports (`initializeApp`, `getAuth`, `GoogleAuthProvider`), never `firebase.auth()`.
7.4. Protect chat POST routes with `verifyFirebaseToken` middleware returning `401` JSON on missing/invalid Bearer token.
7.5. Guard WebMCP with `'modelContext' in navigator`, unregister tools on unmount, and enforce `await client.requestUserInteraction(...)` on every mutating tool.
7.6. Expose `/public/llms.txt` and `/public/robots.txt`.
