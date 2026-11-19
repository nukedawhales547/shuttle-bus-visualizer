import QRCode from 'qrcode'

const STORAGE = {
  route: 'yorku-shuttle-route',
  schedules: 'yorku-shuttle-schedules',
  reservations: 'yorku-shuttle-reservations',
  session: 'yorku-shuttle-session',
}

const root = document.querySelector('#shuttle-app-root')
let routes = []
let schedules = []
let reservations = readSaved(STORAGE.reservations, [])
let session = readSaved(STORAGE.session, null)
let selectedRouteId = readSaved(STORAGE.route, '')
let activeView = 'next'
let toastTimer

function readSaved(key, fallback) {
  try {
    const saved = localStorage.getItem(key)
    return saved ? JSON.parse(saved) : fallback
  } catch {
    return fallback
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch (error) {
    console.error(`Could not save ${key} to local storage.`, error)
    showToast('This change could not be saved on this device.')
  }
}

function showToast(message) {
  const region = document.querySelector('.toast-region')
  if (!region) return
  region.textContent = message
  region.classList.add('is-visible')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => region.classList.remove('is-visible'), 3200)
}

function createSchedules(data) {
  const today = new Date().toDateString()
  const now = Date.now()
  return data.routes.flatMap((route) =>
    data.departureOffsetsMinutes.map((offset, index) => ({
      scheduleId: `${route.id}-${now}-${index}`,
      shuttleId: `SH-${route.routeCode}-${String(index + 1).padStart(2, '0')}`,
      routeId: route.id,
      departureTime: now + offset * 60_000,
      etaMinutes: Math.max(4, Math.round(offset * 0.42)),
      totalSeats: data.seatCapacities[index % data.seatCapacities.length],
      bookedSeats: data.prebookedSeats[index % data.prebookedSeats.length],
      serviceDay: today,
    })),
  )
}

function getSchedules(data) {
  const saved = readSaved(STORAGE.schedules, [])
  const today = new Date().toDateString()
  if (Array.isArray(saved) && saved.length && saved[0].serviceDay === today) return saved
  const fresh = createSchedules(data)
  save(STORAGE.schedules, fresh)
  return fresh
}

function routeFor(routeId) {
  return routes.find((route) => route.id === routeId) || routes[0]
}

function scheduleFor(scheduleId) {
  return schedules.find((schedule) => schedule.scheduleId === scheduleId)
}

function reservationFor(scheduleId) {
  return reservations.find(
    (reservation) => reservation.scheduleId === scheduleId && reservation.status === 'Confirmed',
  )
}

function availableSeats(schedule) {
  const reserved = reservations.filter(
    (reservation) =>
      reservation.scheduleId === schedule.scheduleId && reservation.status === 'Confirmed',
  ).length
  return Math.min(schedule.totalSeats, Math.max(0, schedule.totalSeats - schedule.bookedSeats - reserved))
}

function tripStatus(schedule) {
  const minutes = (schedule.departureTime - Date.now()) / 60_000
  if (minutes <= 0) return 'Departed'
  if (minutes <= 10) return 'Arriving Now'
  if (minutes <= 45) return 'Upcoming'
  return 'Scheduled'
}

function formatTime(timestamp) {
  return new Intl.DateTimeFormat('en-CA', { hour: 'numeric', minute: '2-digit' }).format(timestamp)
}

function formatCountdown(timestamp) {
  const seconds = Math.max(0, Math.floor((timestamp - Date.now()) / 1000))
  const hours = String(Math.floor(seconds / 3600)).padStart(2, '0')
  const minutes = String(Math.floor((seconds % 3600) / 60)).padStart(2, '0')
  return `${hours}:${minutes}:${String(seconds % 60).padStart(2, '0')}`
}

function formatShortCountdown(timestamp) {
  const seconds = Math.max(0, Math.floor((timestamp - Date.now()) / 1000))
  const minutes = Math.floor(seconds / 60)
  if (minutes >= 60) return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`
  return `${minutes}m ${String(seconds % 60).padStart(2, '0')}s`
}

function statusBadge(status) {
  return `<span class="status-badge status-${status.toLowerCase().replaceAll(' ', '-')}">${status}</span>`
}

function renderLogin() {
  root.innerHTML = `
    <main class="login-page">
      <div class="login-container">
        <header class="login-branding">
          <div class="login-icon" aria-hidden="true">
            <svg viewBox="0 0 32 32"><path d="M5 23V10a3 3 0 0 1 3-3h16a3 3 0 0 1 3 3v13M5 23h22M9 23v3m14-3v3M7 14h18M11 7v7m10-7v7"/></svg>
          </div>
          <h1><span>YorkU</span> Shuttle</h1>
          <p>Devs On-The-Go · Campus Transit Visualizer</p>
        </header>
        <form class="login-form" id="login-form">
          <label for="login-username">Passport York username</label>
          <input id="login-username" name="username" type="text" value="Tester@gmail.com" autocomplete="username" autocapitalize="none" spellcheck="false" required>
          <div class="password-label">
            <label for="login-password">Password</label>
            <span>Student Portal</span>
          </div>
          <div class="password-field">
            <input id="login-password" name="password" type="password" value="shuttle-demo" autocomplete="current-password" required>
            <button type="button" class="password-toggle" data-action="toggle-password" aria-label="Show password" aria-pressed="false">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.2-6 9.5-6 9.5 6 9.5 6-3.2 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.8"/></svg>
            </button>
          </div>
          <button class="login-submit" type="submit">Login</button>
          <p class="login-hint">Demo sign-in only — any username and password will work.</p>
        </form>
        <p class="login-footer">YORK UNIVERSITY <span>·</span> CAMPUS TRANSIT</p>
      </div>
    </main>
  `
}

function renderRouteTabs(route) {
  return routes.map((item) => `
    <button class="route-tab ${item.id === route.id ? 'is-selected' : ''}" type="button"
      data-action="route" data-route="${item.id}" aria-pressed="${item.id === route.id}"
      aria-label="Show ${item.label} departures">${item.label}</button>
  `).join('')
}

function renderDeparture(schedule) {
  const route = routeFor(schedule.routeId)
  const status = tripStatus(schedule)
  const seats = availableSeats(schedule)
  const booked = reservationFor(schedule.scheduleId)
  return `
    <article class="departure-card departure-${status.toLowerCase().replaceAll(' ', '-')}">
      <button class="departure-card-button" type="button" data-action="details" data-schedule="${schedule.scheduleId}"
        aria-label="${route.label}, departs ${formatTime(schedule.departureTime)}, ${seats} seats available. View details.">
        <span class="card-topline">
          <span class="route-description"><strong>Shuttle ${route.routeCode}</strong><span class="dot">•</span>${route.label}</span>
          ${statusBadge(status)}
        </span>
        <span class="departure-main">
          <span class="departure-time-group">
            <span class="departure-time">${formatTime(schedule.departureTime)}</span>
            <span class="departure-eta" data-countdown="${schedule.departureTime}" data-countdown-format="compact">Departs in ${formatShortCountdown(schedule.departureTime)}</span>
          </span>
          <span class="seat-count ${seats < 5 ? 'seat-low' : ''}">${seats} ${seats === 1 ? 'seat' : 'seats'} open</span>
        </span>
        <span class="card-bottomline">
          <span class="pickup-location"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 14s5-4.4 5-8A5 5 0 1 0 3 6c0 3.6 5 8 5 8Z"/><circle cx="8" cy="6" r="1.7"/></svg>${route.pickup}</span>
          <span class="card-link">${booked ? 'Your seat' : seats ? 'Details' : 'Full'} <span aria-hidden="true">↗</span></span>
        </span>
      </button>
    </article>
  `
}

function renderApp() {
  const route = routeFor(selectedRouteId)
  const future = schedules
    .filter((schedule) => schedule.routeId === route.id && schedule.departureTime > Date.now())
    .sort((a, b) => a.departureTime - b.departureTime)
  const nextAvailable = future.filter((schedule) => availableSeats(schedule) > 0).slice(0, 5)
  const firstTrip = future[0]
  const shown = activeView === 'day' ? future : nextAvailable
  const offline = !navigator.onLine
  const activePasses = reservations.filter((reservation) => reservation.status === 'Confirmed').length

  root.innerHTML = `
    <div class="app-shell">
      <header class="topbar">
        <a class="brand" href="#" aria-label="YorkU Shuttle home">
          <span class="brand-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 17V7.5A2.5 2.5 0 0 1 6.5 5h11A2.5 2.5 0 0 1 20 7.5V17M4 17h16M7 17v2m10-2v2M5 10h14M8 5v5m8-5v5"/></svg></span>
          <span class="brand-name">YorkU <span>Shuttle</span></span>
        </a>
        <div class="topbar-actions">
          <span class="connection-pill ${offline ? 'is-offline' : ''}" aria-live="polite">
            <span class="connection-dot"></span>${offline ? 'Offline' : 'Online'}
          </span>
          <button type="button" class="icon-button" data-action="passes" aria-label="Open my boarding passes">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.2"/><path d="M5.5 19a6.5 6.5 0 0 1 13 0"/></svg>
          </button>
          <button type="button" class="sign-out-button" data-action="sign-out">Sign out</button>
        </div>
      </header>
      <main class="page-content">
        ${offline ? `<div class="offline-banner" role="status"><span><strong>You're offline.</strong> Unable to connect live schedules. Showing the last cached timetable.</span><button type="button" data-action="retry">Retry</button></div>` : ''}
        <section class="hero-card" aria-label="Next shuttle departure">
          <div class="hero-copy">
            <div class="hero-eyebrow"><span class="hero-live-dot"></span> SHUTTLE ${route.routeCode} <span class="hero-separator">•</span> NEXT DEPARTURE</div>
            <h1>${route.origin.replace(' Campus', '')} <span aria-hidden="true">→</span> ${route.destination.replace(' Campus', '')}</h1>
            <p class="hero-pickup"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 14s5-4.4 5-8A5 5 0 1 0 3 6c0 3.6 5 8 5 8Z"/><circle cx="8" cy="6" r="1.7"/></svg>${route.pickup}</p>
          </div>
          <div class="hero-countdown">
            <span class="countdown-label">DEPARTS IN</span>
            <span class="countdown-time" data-countdown="${firstTrip?.departureTime || ''}">${firstTrip ? formatCountdown(firstTrip.departureTime) : '--:--:--'}</span>
            <span class="countdown-departure">${firstTrip ? `${formatTime(firstTrip.departureTime)} · ${availableSeats(firstTrip)} seats left` : 'No upcoming trips'}</span>
          </div>
          <span class="hero-decoration" aria-hidden="true"></span>
        </section>
        <section class="route-section" aria-labelledby="route-heading">
          <div class="section-overline"><h2 id="route-heading">ROUTE FILTER</h2><span>Tap to switch campus</span></div>
          <nav class="route-tabs" aria-label="Choose a campus route">${renderRouteTabs(route)}</nav>
        </section>
        <section class="departures-section" aria-labelledby="departures-heading">
          <div class="departures-heading">
            <div><p class="section-kicker">YOUR CAMPUS CONNECTION</p>
              <h2 id="departures-heading">${activeView === 'day' ? 'Full Day Schedule' : 'Upcoming Departures'} <span class="heading-subtitle">${activeView === 'day' ? `(${future.length})` : '(Next 5)'}</span></h2>
            </div>
            <div class="view-switch" role="tablist" aria-label="Departure view">
              <button type="button" role="tab" data-action="view" data-view="next" aria-selected="${activeView === 'next'}" class="${activeView === 'next' ? 'is-active' : ''}">Next 5</button>
              <button type="button" role="tab" data-action="view" data-view="day" aria-selected="${activeView === 'day'}" class="${activeView === 'day' ? 'is-active' : ''}">Full day</button>
            </div>
          </div>
          <div class="departure-list">${shown.length ? shown.map(renderDeparture).join('') : `
            <div class="empty-state"><span class="empty-icon" aria-hidden="true">◷</span>
              <strong>No upcoming shuttles found for this route.</strong><p>Try another route or check the full day schedule.</p>
            </div>`}</div>
        </section>
        <aside class="service-note">
          <span class="service-note-icon" aria-hidden="true">✦</span>
          <span><strong>A smoother ride starts here.</strong><br>Reserve a seat and keep your pass ready, even offline.</span>
          <span class="service-note-art" aria-hidden="true">Y</span>
        </aside>
      </main>
      <footer class="bottom-bar">
        <button type="button" class="pass-button" data-action="passes" aria-label="Open offline boarding pass">
          <span class="pass-button-icon" aria-hidden="true">⌗</span>
          <span>${activePasses ? `Open offline boarding pass <span class="pass-count">${activePasses}</span>` : 'My offline boarding pass'}</span>
          <span class="button-arrow" aria-hidden="true">↗</span>
        </button>
      </footer>
      <dialog class="app-dialog" id="details-dialog" aria-labelledby="details-title"><div class="dialog-content" id="details-content"></div></dialog>
      <dialog class="app-dialog pass-dialog" id="passes-dialog" aria-labelledby="passes-title"><div class="dialog-content" id="passes-content"></div></dialog>
      <div class="toast-region" aria-live="assertive" aria-atomic="true"></div>
    </div>
  `

  document.querySelectorAll('dialog').forEach((dialog) => {
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close()
    })
  })
  updateCountdowns()
}

function detailsMarkup(schedule) {
  const route = routeFor(schedule.routeId)
  const seats = availableSeats(schedule)
  const reservation = reservationFor(schedule.scheduleId)
  const minutes = (schedule.departureTime - Date.now()) / 60_000
  const canBook = minutes <= 120 && minutes > 5 && seats > 0 && !reservation
  const reason = reservation
    ? 'You already have a seat reserved for this shuttle.'
    : seats <= 0
      ? 'This shuttle is full. Choose another departure.'
      : minutes > 120
        ? 'Reservations open 2 hours before departure.'
        : minutes <= 5
          ? 'The reservation window has closed.'
          : ''

  return `
    <button class="dialog-close" type="button" data-action="close-dialog" aria-label="Close details">×</button>
    <p class="dialog-eyebrow">SHUTTLE ${route.routeCode} <span>•</span> ${tripStatus(schedule)}</p>
    <h2 id="details-title">${route.origin.replace(' Campus', '')} <span aria-hidden="true">→</span> ${route.destination.replace(' Campus', '')}</h2>
    <p class="dialog-time">${formatTime(schedule.departureTime)} <span>·</span> Departs in <span data-countdown="${schedule.departureTime}">${formatCountdown(schedule.departureTime)}</span></p>
    <div class="route-stops">
      <div class="route-stop"><span class="stop-pin start"></span><span><small>PICKUP</small><strong>${route.pickup}</strong></span></div>
      <div class="route-line"></div>
      <div class="route-stop"><span class="stop-pin end"></span><span><small>DROP-OFF</small><strong>${route.dropoff}</strong></span></div>
    </div>
    <p class="stop-note">${route.note}</p>
    <div class="seat-summary"><span class="seat-summary-icon" aria-hidden="true">♧</span>
      <span><strong>${seats} ${seats === 1 ? 'seat' : 'seats'} available</strong><small>${schedule.totalSeats} total seats on this shuttle</small></span>
      <span class="seat-summary-status">${statusBadge(tripStatus(schedule))}</span>
    </div>
    ${reason ? `<p class="booking-note" role="status">${reason}</p>` : ''}
    <button class="primary-button dialog-primary" type="button" data-action="${reservation ? 'passes' : 'book'}" data-schedule="${schedule.scheduleId}" ${canBook || reservation ? '' : 'disabled'}>
      ${reservation ? 'View your boarding pass' : canBook ? 'Reserve my seat' : seats <= 0 ? 'Shuttle is full' : 'Booking unavailable'}<span aria-hidden="true">↗</span>
    </button>
    <p class="window-note">Free cancellation anytime before departure.</p>
  `
}

function openDetails(scheduleId) {
  const schedule = scheduleFor(scheduleId)
  if (!schedule) return
  document.querySelector('#details-content').innerHTML = detailsMarkup(schedule)
  document.querySelector('#details-dialog').showModal()
}

function passMarkup(reservation) {
  const route = routeFor(reservation.routeId)
  return `
    <article class="pass-card">
      <div class="pass-card-heading">
        <div><p class="dialog-eyebrow">YORKU SHUTTLE · ${route.routeCode}</p>
          <h3>${route.origin.replace(' Campus', '')} <span aria-hidden="true">→</span> ${route.destination.replace(' Campus', '')}</h3>
        </div>
        <span class="confirmed-pill"><span></span>Confirmed</span>
      </div>
      <div class="pass-trip-details">
        <span><small>DEPARTURE</small><strong>${formatTime(reservation.departureTime)}</strong></span>
        <span><small>PICKUP</small><strong>${reservation.pickupLocation}</strong></span>
      </div>
      <div class="qr-container">
        <div class="qr-code" data-qr="${reservation.bookingId}" role="img" aria-label="QR boarding code for booking ${reservation.bookingId}">
          <span class="qr-loading" aria-label="Generating QR code"></span>
        </div>
        <p>Show this code when you board</p><small>BOOKING ID · ${reservation.bookingId}</small>
      </div>
      <button type="button" class="text-button cancel-button" data-action="cancel" data-booking="${reservation.bookingId}">Cancel reservation</button>
    </article>
  `
}

function openPasses() {
  const active = reservations
    .filter((reservation) => reservation.status === 'Confirmed')
    .sort((a, b) => a.departureTime - b.departureTime)
  const content = document.querySelector('#passes-content')
  content.innerHTML = `
    <button class="dialog-close" type="button" data-action="close-dialog" aria-label="Close boarding passes">×</button>
    <p class="dialog-eyebrow">READY WHEN YOU ARE</p><h2 id="passes-title">Offline boarding pass</h2>
    <p class="passes-intro">Your pass is saved on this device and works without internet.</p>
    <div class="passes-list">${active.length ? active.map(passMarkup).join('') : `
      <div class="empty-pass"><span class="empty-pass-icon" aria-hidden="true">⌗</span><strong>No active passes yet</strong>
        <p>Choose an upcoming shuttle and reserve your seat. Your offline pass will show up here.</p>
        <button class="primary-button" type="button" data-action="close-and-explore">Explore departures</button>
      </div>`}</div>
  `
  document.querySelector('#passes-dialog').showModal()
  active.forEach((reservation) => {
    const code = document.querySelector(`[data-qr="${reservation.bookingId}"]`)
    if (!code) {
      console.error(`Could not find the QR code container for booking ${reservation.bookingId}.`)
      return
    }

    const qrPayload = reservation.qrPayload || JSON.stringify({
      bookingId: reservation.bookingId,
      route: reservation.routeSummary,
      departureTime: reservation.departureTime,
    })
    makeQrSvg(qrPayload).then((svg) => {
      if (code.isConnected) code.innerHTML = svg
    }).catch((error) => {
      console.error('Could not generate the boarding pass QR code.', error)
      if (code.isConnected) {
        code.classList.add('qr-error')
        code.textContent = 'QR code unavailable'
      }
    })
  })
}

function bookSeat(schedule) {
  const minutes = (schedule.departureTime - Date.now()) / 60_000
  if (reservationFor(schedule.scheduleId)) return showToast('You already have a reservation for this shuttle.')
  if (availableSeats(schedule) <= 0) return showToast('This shuttle is full. Choose another departure.')
  if (minutes > 120 || minutes <= 5) {
    return showToast(minutes > 120 ? 'Reservations open 2 hours before departure.' : 'The reservation window has closed.')
  }

  const route = routeFor(schedule.routeId)
  const bookingId = `YU-${crypto.randomUUID().slice(0, 8).toUpperCase()}`
  const reservation = {
    bookingId,
    scheduleId: schedule.scheduleId,
    routeId: route.id,
    routeSummary: route.label,
    pickupLocation: route.pickup,
    departureTime: schedule.departureTime,
    qrPayload: JSON.stringify({
      bookingId,
      scheduleId: schedule.scheduleId,
      route: route.label,
      departureTime: schedule.departureTime,
    }),
    createdAt: new Date().toISOString(),
    status: 'Confirmed',
  }
  reservations.push(reservation)
  save(STORAGE.reservations, reservations)
  document.querySelector('#details-dialog').close()
  renderApp()
  openPasses()
  showToast('Seat reserved! Your offline boarding pass is ready.')
}

function cancelSeat(bookingId) {
  const index = reservations.findIndex(
    (reservation) => reservation.bookingId === bookingId && reservation.status === 'Confirmed',
  )
  if (index < 0) return
  reservations[index] = { ...reservations[index], status: 'Cancelled', cancelledAt: new Date().toISOString() }
  save(STORAGE.reservations, reservations)
  renderApp()
  openPasses()
  showToast('Reservation cancelled. Your seat is available again.')
}

function updateCountdowns() {
  document.querySelectorAll('[data-countdown]').forEach((element) => {
    const timestamp = Number(element.dataset.countdown)
    if (!timestamp) return
    element.textContent = element.dataset.countdownFormat === 'compact'
      ? `Departs in ${formatShortCountdown(timestamp)}`
      : formatCountdown(timestamp)
  })
}

function makeQrSvg(text) {
  return QRCode.toString(text, {
    type: 'svg',
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 204,
    color: { dark: '#1a0f0a', light: '#fff' },
  })
}

root.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]')
  if (!button) return
  const { action, route: routeId, view, schedule: scheduleId, booking: bookingId } = button.dataset

  if (action === 'route') {
    selectedRouteId = routeId
    save(STORAGE.route, routeId)
    activeView = 'next'
    renderApp()
  } else if (action === 'view') {
    activeView = view
    renderApp()
  } else if (action === 'details') {
    openDetails(scheduleId)
  } else if (action === 'book') {
    const schedule = scheduleFor(scheduleId)
    if (schedule) bookSeat(schedule)
  } else if (action === 'passes') {
    openPasses()
  } else if (action === 'cancel') {
    cancelSeat(bookingId)
  } else if (action === 'close-dialog') {
    button.closest('dialog').close()
  } else if (action === 'close-and-explore') {
    document.querySelector('#passes-dialog').close()
  } else if (action === 'retry') {
    location.reload()
  } else if (action === 'toggle-password') {
    const input = document.querySelector('#login-password')
    if (!input) return
    const show = input.type === 'password'
    input.type = show ? 'text' : 'password'
    button.setAttribute('aria-pressed', String(show))
    button.setAttribute('aria-label', show ? 'Hide password' : 'Show password')
  } else if (action === 'sign-out') {
    try {
      localStorage.removeItem(STORAGE.session)
    } catch (error) {
      console.error('Could not clear the local demo session.', error)
    }
    session = null
    renderLogin()
  }
})

root.addEventListener('submit', (event) => {
  if (event.target.id !== 'login-form') return
  event.preventDefault()
  const form = event.target
  const username = form.elements.username.value.trim()
  const password = form.elements.password.value
  if (!username || !password) return
  session = { username }
  save(STORAGE.session, session)
  renderApp()
})

function renderCurrentView() {
  if (session) renderApp()
  else renderLogin()
}

window.addEventListener('online', renderCurrentView)
window.addEventListener('offline', renderCurrentView)
setInterval(updateCountdowns, 1000)
setInterval(() => {
  if (session && !document.querySelector('dialog[open]')) renderApp()
}, 60_000)

async function start() {
  root.innerHTML = `
    <div class="loading-shell" role="status" aria-label="Loading shuttle schedules">
      <span class="loading-mark">Y</span><span class="skeleton-line"></span><span class="skeleton-card"></span><span class="skeleton-card"></span>
    </div>
  `
  try {
    const response = await fetch(new URL('./data.json', import.meta.url))
    if (!response.ok) throw new Error(`Timetable data returned ${response.status}.`)
    const data = await response.json()
    routes = data.routes
    if (!routes.some((route) => route.id === selectedRouteId)) selectedRouteId = routes[0].id
    schedules = getSchedules(data)
    renderCurrentView()
  } catch (error) {
    console.error('Could not load the shuttle timetable.', error)
    root.innerHTML = '<main class="load-error"><strong>Could not load the shuttle timetable.</strong><p>Open this folder through a local static web server and try again.</p></main>'
  }
}

start()
