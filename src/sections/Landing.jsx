import { useEffect, useState } from 'react'
import {
  ArrowRight, CalendarDays, Check, CheckCircle2, Download, Heart, LockKeyhole,
  MessageCircle, Sparkles, Wallet, X,
} from 'lucide-react'

const FEATURES = [
  {
    icon: CalendarDays,
    tone: 'sage',
    title: 'Plans that find their place',
    copy: 'Keep date nights, appointments and the small things you look forward to on one shared calendar.',
  },
  {
    icon: CheckCircle2,
    tone: 'blue',
    title: 'A lighter mental load',
    copy: 'Share the to-dos, see what is next and celebrate the little things you get done together.',
  },
  {
    icon: Wallet,
    tone: 'amber',
    title: 'Money without the mystery',
    copy: 'Track household spending, set a gentle budget and save towards something you both want.',
  },
  {
    icon: MessageCircle,
    tone: 'rose',
    title: 'Little notes, big meaning',
    copy: 'Leave reminders, photos and small love notes in a private place that belongs to the two of you.',
  },
]

const STEPS = [
  ['01', 'Make it yours', 'Create your space and give your little corner of the internet a name.'],
  ['02', 'Bring your person in', 'Share a private invite code. OURSPACE is designed for two, not a crowd.'],
  ['03', 'Get on with living', 'Plan the week, share the load and keep the good bits close.'],
]

export default function Landing({ onLogin, onStart }) {
  const [installPrompt, setInstallPrompt] = useState(null)
  const [installMessage, setInstallMessage] = useState('')
  const [installed, setInstalled] = useState(false)
  const [isIOS, setIsIOS] = useState(false)

  useEffect(() => {
    setInstalled(window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true)
    setIsIOS(/iphone|ipad|ipod/i.test(window.navigator.userAgent))

    const onBeforeInstall = (event) => {
      event.preventDefault()
      setInstallPrompt(event)
    }
    const onInstalled = () => {
      setInstalled(true)
      setInstallPrompt(null)
      setInstallMessage('OURSPACE is installed. Your shared space is ready whenever you are.')
    }

    window.addEventListener('beforeinstallprompt', onBeforeInstall)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  const installApp = async () => {
    if (installed) {
      setInstallMessage('OURSPACE is already installed on this device.')
      return
    }
    if (!installPrompt) {
      setInstallMessage(isIOS
        ? 'To add OURSPACE on iPhone or iPad, tap Share in Safari, then choose “Add to Home Screen.”'
        : 'Open your browser menu and choose “Install OURSPACE” or “Add to Home Screen” to keep it close.')
      return
    }

    try {
      await installPrompt.prompt()
      const choice = await installPrompt.userChoice
      setInstallMessage(choice?.outcome === 'accepted'
        ? 'OURSPACE is on its way to your home screen.'
        : 'No rush. You can install OURSPACE from your browser menu any time.')
    } catch {
      setInstallMessage('Open your browser menu and choose “Install OURSPACE” or “Add to Home Screen.”')
    } finally {
      setInstallPrompt(null)
    }
  }

  return (
    <div className="landing-page">
      <header className="landing-nav">
        <a className="landing-brand" href="#/" aria-label="OURSPACE home">
          <span className="landing-brand__mark"><Sparkles size={17} /></span>
          <span>OURSPACE</span>
        </a>
        <nav className="landing-nav__links" aria-label="On this page">
          <a href="#why-ourspace">Why OURSPACE</a>
          <a href="#how-it-works">How it works</a>
          <a href="#privacy">Your privacy</a>
        </nav>
        <div className="landing-nav__actions">
          <button type="button" className="landing-install-link" onClick={installApp}>
            <Download size={15} /> <span>Install app</span>
          </button>
          <button type="button" className="landing-login" onClick={onLogin}>Sign in</button>
        </div>
      </header>

      <main>
        <section className="landing-hero">
          <div className="landing-hero__copy">
            <span className="landing-eyebrow"><i /> A little more in sync</span>
            <h1>Make room for <em>more us.</em></h1>
            <p className="landing-hero__lead">
              A shared home for all the little things that make a life together. Make plans,
              split the mental load and keep the good bits close.
            </p>
            <div className="landing-hero__actions">
              <button type="button" className="landing-button landing-button--primary" onClick={onStart}>
                Create your space <ArrowRight size={17} />
              </button>
              <button type="button" className="landing-button landing-button--quiet" onClick={installApp}>
                <Download size={16} /> Get the app
              </button>
            </div>
            <div className="landing-hero__reassurance">
              <span className="landing-hero__avatars" aria-hidden="true"><i>D</i><i>J</i></span>
              <span><strong>Made for two.</strong> Private, calm and yours.</span>
            </div>
          </div>

          <div className="landing-art" role="img" aria-label="A preview of a shared OURSPACE home">
            <div className="landing-art__halo" />
            <div className="landing-art__spark landing-art__spark--one">✳</div>
            <div className="landing-art__spark landing-art__spark--two">✦</div>
            <div className="landing-board">
              <div className="landing-board__top">
                <div className="landing-board__brand"><span><Sparkles size={13} /></span> OURSPACE</div>
                <span className="landing-board__live"><i /> YOUR SHARED SPACE</span>
              </div>
              <div className="landing-board__welcome">
                <div><small>MONDAY, 12 MAY</small><strong>A good week starts here.</strong></div>
                <span className="landing-board__sun">☀</span>
              </div>
              <div className="landing-board__grid">
                <div className="landing-board__calendar">
                  <div className="landing-board__section-head"><span>COMING UP</span><small>THIS WEEK</small></div>
                  <div className="landing-board__event">
                    <span className="landing-board__date"><small>WED</small><strong>14</strong></span>
                    <span><small>6:30 PM · TOGETHER</small><strong>Dinner at home</strong></span>
                    <i />
                  </div>
                  <div className="landing-board__event">
                    <span className="landing-board__date landing-board__date--blue"><small>SAT</small><strong>17</strong></span>
                    <span><small>ALL DAY · PLANS</small><strong>Slow morning ☕</strong></span>
                    <i />
                  </div>
                </div>
                <div className="landing-board__task-card">
                  <div className="landing-board__section-head"><span>A FEW LITTLE THINGS</span><small>2 LEFT</small></div>
                  <div className="landing-board__task is-complete"><i><Check size={10} /></i><span>Water the plants</span></div>
                  <div className="landing-board__task"><i /><span>Pick up groceries</span></div>
                  <div className="landing-board__task"><i /><span>Choose a film</span></div>
                </div>
              </div>
              <div className="landing-board__note">
                <span className="landing-board__note-icon"><Heart size={14} /></span>
                <span><small>A NOTE FROM JAMIE</small><strong>Got your favourite tea ♡</strong></span>
                <span className="landing-board__note-time">just now</span>
              </div>
            </div>
            <div className="landing-float landing-float--privacy"><span><LockKeyhole size={15} /></span><div><strong>Just you two</strong><small>Your own private space</small></div></div>
            <div className="landing-float landing-float--together"><span className="landing-float__check"><Check size={14} /></span><div><strong>Groceries, sorted</strong><small>A little less to remember</small></div></div>
          </div>
        </section>

        <div className="landing-ribbon" aria-label="OURSPACE brings everyday life together">
          <span>THE EVERYDAY, TOGETHER</span><i /><span>PLANS</span><i /><span>HOME</span><i /><span>MONEY</span><i /><span>THE LITTLE THINGS</span>
        </div>

        <section className="landing-features" id="why-ourspace">
          <div className="landing-section-heading">
            <span className="landing-eyebrow"><i /> Your life, in one place</span>
            <h2>Less keeping track.<br /><em>More being together.</em></h2>
            <p>OURSPACE gives the practical stuff a home, so it takes up less room in your head.</p>
          </div>
          <div className="landing-feature-grid">
            {FEATURES.map(({ icon: Icon, tone, title, copy }, index) => (
              <article className={`landing-feature landing-feature--${tone}`} key={title}>
                <div className="landing-feature__icon"><Icon size={19} /></div>
                <span className="landing-feature__number">0{index + 1}</span>
                <h3>{title}</h3>
                <p>{copy}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="landing-how" id="how-it-works">
          <div className="landing-how__intro">
            <span className="landing-eyebrow"><i /> Easy as being us</span>
            <h2>Start with two.<br /><em>Make it yours.</em></h2>
            <p>No complicated setup. Just a little space for the life you’re already making together.</p>
            <button type="button" className="landing-text-link" onClick={onStart}>Start your shared space <ArrowRight size={16} /></button>
          </div>
          <div className="landing-steps">
            {STEPS.map(([number, title, copy]) => (
              <article className="landing-step" key={number}>
                <span className="landing-step__number">{number}</span>
                <div><h3>{title}</h3><p>{copy}</p></div>
              </article>
            ))}
          </div>
        </section>

        <section className="landing-privacy" id="privacy">
          <div className="landing-privacy__mark"><LockKeyhole size={21} /></div>
          <div className="landing-privacy__copy">
            <span className="landing-eyebrow"><i /> A space that stays yours</span>
            <h2>Private means <em>private.</em></h2>
            <p>Your household is shared only with the person you invite. No public profiles, no noisy feeds—just the two of you and the life you share.</p>
          </div>
          <div className="landing-privacy__stamp"><span>01</span><small>SPACE<br />FOR TWO</small></div>
        </section>

        <section className="landing-final">
          <span className="landing-eyebrow"><i /> Your shared life starts here</span>
          <h2>A little more space<br />for <em>what matters.</em></h2>
          <p>Make your home for two. Bring your person when you’re ready.</p>
          <div className="landing-hero__actions">
            <button type="button" className="landing-button landing-button--primary" onClick={onStart}>Create your space <ArrowRight size={17} /></button>
            <button type="button" className="landing-button landing-button--quiet" onClick={installApp}><Download size={16} /> Install OURSPACE</button>
          </div>
          <span className="landing-final__login">Already have an account? <button type="button" onClick={onLogin}>Sign in</button></span>
        </section>
      </main>

      <footer className="landing-footer">
        <a className="landing-brand" href="#/" aria-label="OURSPACE home"><span className="landing-brand__mark"><Sparkles size={15} /></span><span>OURSPACE</span></a>
        <span>A little space for the life you share.</span>
        <button type="button" onClick={onLogin}>Sign in <ArrowRight size={13} /></button>
      </footer>

      {installMessage && (
        <div className="landing-install-message" role="status">
          <span><Download size={17} /></span>
          <p>{installMessage}</p>
          <button type="button" onClick={() => setInstallMessage('')} aria-label="Dismiss install message"><X size={17} /></button>
        </div>
      )}
    </div>
  )
}
