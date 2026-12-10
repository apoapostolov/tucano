// The six extensions an agent's browser can carry, one row each (Settings › Agents › Extensões do
// navegador), and under them one switch for how that browser behaves. Each row is its own switch: on
// downloads it, sets it up for an agent and puts it in the next session's browser; off takes its folder
// off the disk. The catalogue of the five lives in shared/addons.ts, which the core also installs from,
// so a name cannot drift from what is on disk.
import type { ReactNode } from 'react'
import { L } from '../../../shared/lang'
import { ADD_ONS, addOnOn, addOnsOf } from '../../../shared/addons'
import type { AddOn } from '../../../shared/types'
import { useStore, updateSettings } from '../store'
import { Icon, Toggle, type IconName } from './ui'

// What each one promises to fix, in one line, and the glyph that stands for it. The store's own logo would
// be a second download for a picture, and it is not there before the extension is.
const LOOK: Record<AddOn, { icon: IconName; fixes: () => string }> = {
  ads: { icon: 'shield', fixes: () => L('ui.agentAddOns.takesTheAdsOffThePageAnd') },
  cookies: { icon: 'hide', fixes: () => L('ui.agentAddOns.closesTheCookieNoticeByItself') },
  consent: { icon: 'ask', fixes: () => L('ui.agentAddOns.answersTheConsentDialogIncluding') },
  popups: { icon: 'layers', fixes: () => L('ui.agentAddOns.clearsWhatSitsOnTopOfThe') },
  clutter: { icon: 'book', fixes: () => L('ui.agentAddOns.leavesThePageAsWhatIsReadable') },
  defuddle: { icon: 'clip', fixes: () => L('ui.agentAddOns.pullsTheArticleOutOfThePage') }
}

export function AgentAddOns(): ReactNode {
  const stored = useStore((s) => s.settings.browserAddOns)
  const info = useStore((s) => s.settings.addOns)
  const accessible = useStore((s) => !!s.settings.browserAccessibility)
  const browser = info?.browser
  return (
    <>
      {/* Chrome for Testing, which the five share: the one download that is not any of their switches. */}
      {browser?.state === 'preparing' && (
        <p className="muted small">
          {L('ui.agentAddOns.downloadingChromeForTesting')}
          {browser.progress?.total ? ` · ${Math.min(99, Math.round((browser.progress.received / browser.progress.total) * 100))}%` : '…'}{' '}
          {L('ui.agentAddOns.browserWorksAsItIsUntilIt')}
        </p>
      )}
      {browser?.state === 'failed' && (
        <p className="field__error">
          {L('ui.agentAddOns.chromeForTestingIsntAvailable')}
          {browser.error ?? ''}
        </p>
      )}
      {ADD_ONS.map((extension) => {
        const look = LOOK[extension.key]
        const step = info?.extensions[extension.key]
        return (
          <div className="key-row" key={extension.key}>
            <Icon name={look.icon} />
            <div className="grow">
              <strong>{extension.name}</strong>
              <p className="muted small">{look.fixes()}</p>
              {step?.state === 'preparing' && <p className="muted small">{L('ui.agentAddOns.downloadingItJoinsTheNext')}</p>}
              {/* Its own vendor's default rather than the one an agent needs: said plainly, under its row. */}
              {step?.note && <p className="muted small">{step.note}</p>}
              {step?.state === 'failed' && (
                <p className="field__error">
                  {L('ui.agentAddOns.itDidntDownload')}
                  {step.error ?? ''}
                </p>
              )}
            </div>
            <Toggle
              on={addOnOn(stored, extension.key)}
              onChange={(v) => updateSettings({ browserAddOns: { ...addOnsOf(stored), [extension.key]: v } })}
            />
          </div>
        )
      })}
      {/* Not an extension: two of Chrome's own switches, which is why it is one row and one word. */}
      <div className="key-row">
        <Icon name="eye" />
        <div className="grow">
          <strong>{L('ui.agentAddOns.additionalAccessibility')}</strong>
          <p className="muted small">
            {L('ui.agentAddOns.pagesAskForLessMotionThe')}
          </p>
        </div>
        <Toggle on={accessible} onChange={(v) => updateSettings({ browserAccessibility: v })} />
      </div>
    </>
  )
}
