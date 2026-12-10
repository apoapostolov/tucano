// Settings › Agents: turn the read-only Proton Pass Vault source on and keep its AI access token
// in the Cofre's encrypted secret store. The token is never shown again after it is saved.
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { L } from '../../../shared/lang'
import { amAdmin, checkProtonPass, protonPass, saveProtonPass, updateSettings, useStore } from '../store'
import { Card, Field, Toggle } from './Pages'
import { Icon } from './ui'

const stateText = (state: string): string =>
  state === 'connected'
    ? L('ui.protonPassCard.connected')
    : state === 'cli-missing'
      ? L('ui.protonPassCard.protonPassNotConnectedPass')
      : state === 'expired'
        ? L('ui.protonPassCard.protonPassNotConnectedThe')
        : L('ui.protonPassCard.protonPassNotConnected')

export function ProtonPassCard(): ReactNode {
  // Unset is on in the core: only an explicit false turns the source off.
  const on = useStore((s) => s.settings.protonPass !== false)
  const admin = useStore(amAdmin)
  const [connection, setConnection] = useState<Awaited<ReturnType<typeof protonPass>>>()
  const [token, setToken] = useState('')
  const [vault, setVault] = useState('')
  const [error, setError] = useState('')
  const tokenRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!admin) return
    void protonPass().then(setConnection).catch(() => setConnection(undefined))
    // A saved token is only a claim. The CLI check is what makes the state honest.
    void checkProtonPass().then(setConnection).catch(() => {})
  }, [admin])

  const save = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    const typed = tokenRef.current?.value?.trim() ?? ''
    setError('')
    try {
      const saved = await saveProtonPass({
        ...(typed ? { token: typed } : {}),
        ...(vault.trim() ? { vault: vault.trim() } : {}),
      })
      setConnection(saved)
      setToken('')
      if (tokenRef.current) tokenRef.current.value = ''
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  const check = async (): Promise<void> => {
    setError('')
    try {
      setConnection(await checkProtonPass())
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  const missing = connection?.state === 'cli-missing'

  return (
    <Card
      title="Proton Pass"
      section="agents-proton-pass"
      lead={L('ui.protonPassCard.vaultReadsProtonPassPasswords')}
    >
      <div className="key-row">
        <Icon name="key" />
        <div className="grow">
          <strong>{L('ui.protonPassCard.readProtonPassThroughThe')}</strong>
          <p className="muted small">{stateText(connection?.state ?? 'not-connected')}</p>
        </div>
        <Toggle on={on} onChange={(v) => updateSettings({ protonPass: v })} label={L('ui.protonPassCard.readProtonPassThroughThe')} />
      </div>
      {connection?.hint && <p className="muted small">{L('ui.protonPassCard.savedToken')}: {connection.hint}</p>}
      {missing && (
        <p className="muted small">
          {L('ui.protonPassCard.installPassCliToUseThisConnection')}{' '}
          <a href="https://protonpass.github.io/pass-cli/" target="_blank" rel="noreferrer">{L('ui.protonPassCard.installPassCli')}</a>
        </p>
      )}
      <form onSubmit={(e) => void save(e)} className="settings-form">
        <Field label={L('ui.protonPassCard.aiAccessToken')} hint={L('ui.protonPassCard.shownAsAfterSaving')}>
          <input ref={tokenRef} type="password" value={token} onChange={(e) => setToken(e.target.value)} placeholder={L('ui.protonPassCard.pasteANewTokenToReplaceThe')} aria-label={L('ui.protonPassCard.protonPassAiAccessToken')} autoComplete="off" />
        </Field>
        <Field label={L('ui.protonPassCard.protonPassVault')}>
          <input value={vault} onChange={(e) => setVault(e.target.value)} placeholder="Personal" aria-label={L('ui.protonPassCard.protonPassVault')} />
        </Field>
        {error && <p className="field__error" role="status">{error}</p>}
        <div className="row row--end">
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => void check()}>{L('ui.protonPassCard.checkConnection')}</button>
          <button type="submit" className="btn btn--primary btn--sm" disabled={!token.trim()}>{L('ui.protonPassCard.saveToken')}</button>
        </div>
      </form>
    </Card>
  )
}
