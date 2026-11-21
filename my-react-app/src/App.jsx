import { useEffect } from 'react'

export default function App() {
  useEffect(() => {
    import('../script.js').catch((error) => {
      console.error('Could not start the shuttle app.', error)
      const mount = document.querySelector('#shuttle-app-root')
      if (mount) {
        mount.innerHTML = '<main class="load-error"><strong>Could not start the shuttle app.</strong><p>Refresh the page and try again.</p></main>'
      }
    })

    if (import.meta.env.PROD && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch((error) => {
        console.error('Could not register the offline app cache.', error)
      })
    }
  }, [])

  return <div id="shuttle-app-root" />
}
