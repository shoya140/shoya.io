import Router from 'next/router'
import NextNprogress from 'nextjs-progressbar'

import { pageview } from 'lib/gatag'

import '../styles/highlight.css'
import '../styles/globals.scss'

Router.events.on('routeChangeComplete', (url) => pageview(url))

const contentReloadUrl =
  process.env.NODE_ENV === 'development' &&
  process.env.NEXT_PUBLIC_CONTENT_RELOAD_URL
if (contentReloadUrl && typeof window !== 'undefined') {
  new EventSource(contentReloadUrl).onmessage = () => window.location.reload()
}

function MyApp({ Component, pageProps }) {
  return (
    <>
      <NextNprogress
        color="#778d9c"
        startPosition={0}
        stopDelayMs={0}
        height={1}
        options={{ showSpinner: false }}
      />
      <Component {...pageProps} />
    </>
  )
}

export default MyApp
