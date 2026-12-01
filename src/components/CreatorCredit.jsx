export default function CreatorCredit({ className = '' }) {
  return (
    <span className={`creator-credit ${className}`.trim()}>
      <span className="creator-credit__mark" aria-hidden="true">nK</span>
      <span className="creator-credit__byline"><small>Made by</small><strong>networKING</strong></span>
    </span>
  )
}
