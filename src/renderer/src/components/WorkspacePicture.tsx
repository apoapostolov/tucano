// The picture a workspace wears in Manage workspaces. It is kept in that workspace's own database
// through the desktop API, so a backup carries it and another workspace never shares it. Bitmaps take
// the connector picture's path: picked or pasted here, shrunk in the window before it is sent.
// The workspace's own window (WorkspacePage.tsx) uses useWorkspacePictureSave below for the same path.
import { useRef, useState, type ReactNode } from 'react'
import { L } from '../../../shared/lang'
import type { WorkspaceSummary } from '../../../shared/workspaces'
import { toast } from '../store'
import { iconFromFile, iconFromAddress, imageFromClipboard } from '../connector-icon'
import { Modal } from './Modal'
import { Icon } from './ui'

type Subject = Pick<WorkspaceSummary, 'id' | 'name' | 'picture'>

const ACCEPT = 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml'

export function WorkspacePictureButton({ workspace, onOpen, disabled = false }: { workspace: WorkspaceSummary; onOpen: () => void; disabled?: boolean }): ReactNode {
  const title = L('ui.workspacePicture.changeNameSPicture', { name: workspace.name })
  return (
    <button type="button" className="workspace-picture__thumb" title={title} aria-label={title} disabled={disabled} onClick={onOpen}>
      <span className="workspace-picture__face">
        {workspace.picture ? <img src={workspace.picture} alt="" /> : <Icon name="layers" size={20} />}
        <span className="workspace-picture__ring" aria-hidden />
        <span className="workspace-picture__edit" aria-hidden><Icon name="edit" size={12} /></span>
      </span>
    </button>
  )
}

// Saving a workspace's picture, however it comes: picked, pasted, dropped or by its address.
export function useWorkspacePictureSave(workspace: Subject): {
  picture: string
  url: string
  setUrl: (url: string) => void
  busy: boolean
  save: (value: Promise<string> | string) => Promise<boolean>
  pasted: (file: File | null) => void
  notice: (e: unknown) => void
} {
  const api = window.tucano.workspaces
  const [picture, setPicture] = useState(workspace.picture ?? '')
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  // The connector picker says why a picture failed in a toast: the window stays open with the old
  // picture and whatever address was typed, so nothing is lost while the person reads the reason.
  // A main-process error arrives with Electron's `Error invoking remote method …` wrapper; the person
  // needs the reason, not the transport it came on.
  const notice = (e: unknown): void => {
    const raw = e instanceof Error && e.message ? e.message : ''
    const reason = raw.replace(/^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/, '')
    toast(reason || L('ui.workspacePicture.iCouldntUseThatImage'))
  }
  const save = async (value: Promise<string> | string): Promise<boolean> => {
    if (!api?.setPicture) return false
    setBusy(true)
    try {
      const next = await value
      await api.setPicture(workspace.id, next)
      setPicture(next)
      if (!next.startsWith('data:')) setUrl('')
      return true
    } catch (e) {
      notice(e)
      return false
    } finally {
      setBusy(false)
    }
  }
  const pasted = (file: File | null): void => {
    if (!file) return notice(L('ui.workspacePicture.thereIsNoImageOnTheClipboard'))
    void save(iconFromFile(file))
  }
  return { picture, url, setUrl, busy, save, pasted, notice }
}

// The picture in a paste, when there is one.
export const pastedImage = (e: React.ClipboardEvent): File | null => [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith('image/'))?.getAsFile?.() ?? null

export const PICTURES = ACCEPT

export function WorkspacePicture({ workspace, value, onClose }: { workspace: WorkspaceSummary; value: string; onClose: () => void }): ReactNode {
  const [picture, setPicture] = useState(value)
  const [address, setAddress] = useState('')
  const [busy, setBusy] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const api = window.tucano.workspaces

  // A main-process error arrives with Electron's `Error invoking remote method …` wrapper; the person
  // needs the reason, not the transport it came on.
  const notice = (e: unknown): void => {
    const raw = e instanceof Error && e.message ? e.message : ''
    const reason = raw.replace(/^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/, '')
    toast(reason || L('ui.workspacePicture.iCouldntUseThatImage'))
  }
  const save = async (next: Promise<string> | string): Promise<void> => {
    if (!api?.setPicture) return toast(L('ui.workspacePicture.thisAppCannotChangeAWorkspace'))
    setBusy(true)
    try {
      const chosen = await next
      await api.setPicture(workspace.id, chosen)
      setPicture(chosen)
      setAddress('')
    } catch (e) {
      notice(e)
    } finally {
      setBusy(false)
    }
  }
  const fromFile = (picked: File | undefined): void => {
    if (picked) void save(iconFromFile(picked))
  }
  const paste = (from: File | null): void => {
    if (!from) return toast(L('ui.workspacePicture.thereIsNoImageOnTheClipboard'))
    void save(iconFromFile(from))
  }
  // The address check throws before it returns a value, so it goes through a promise to reach save's
  // catch and show the same toast a rejected file shows.
  const fromAddress = (): void => { void save(Promise.resolve().then(() => iconFromAddress(address))) }

  return (
    <div
      className="workspace-picture__wrap"
      onPaste={(event) => {
        const item = [...(event.clipboardData?.items ?? [])].find((i) => i.type.startsWith('image/'))
        const from = item?.getAsFile()
        if (from) {
          event.preventDefault()
          paste(from)
        }
      }}
    >
      <Modal usage="workspace_picture" key="picture" title={L('ui.workspacePicture.workspacePicture')} onClose={onClose} className="workspace-picture">
        <div className="workspace-picture__body">
          <p className="muted small modal__lead">{L('ui.workspacePicture.pictureShowsBesideThisWorkspaces')}</p>
          <div className={`workspace-picture__placeholder ${picture ? 'has-picture' : ''}`}>
            {picture ? <img src={picture} alt={L('ui.workspacePicture.nameSPicture', { name: workspace.name })} /> : <><Icon name="image" size={28} /><span>{L('ui.workspacePicture.noPicture')}</span></>}
          </div>
          <div className="workspace-picture__actions">
            <input
              ref={file}
              type="file"
              accept={ACCEPT}
              hidden
              onChange={(event) => {
                const picked = event.target.files?.[0]
                event.target.value = '' // the same file again still counts as a choice
                fromFile(picked)
              }}
            />
            <button type="button" className="btn btn--ghost btn--sm" disabled={busy} onClick={() => file.current?.click()}>{L('ui.workspacePicture.chooseImage')}</button>
            <button type="button" className="btn btn--ghost btn--sm" disabled={busy} onClick={() => void imageFromClipboard().then(paste)}>{L('ui.workspacePicture.pasteImage')}</button>
            {picture && <button type="button" className="btn btn--ghost btn--sm" disabled={busy} onClick={() => void save('')}>{L('ui.workspacePicture.useTheDefault')}</button>}
          </div>
          <label className="field">
            <span className="field__label">{L('ui.workspacePicture.imageAddress')}</span>
            <div className="row workspace-picture__url">
              <input type="url" value={address} placeholder="https://" aria-label={L('ui.workspacePicture.imageAddress')} onChange={(event) => setAddress(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !busy && address.trim()) { event.preventDefault(); fromAddress() } }} />
              <button type="button" className="btn btn--ghost btn--sm" disabled={busy || !address.trim()} onClick={fromAddress}>{L('ui.workspacePicture.add')}</button>
            </div>
          </label>
          <p className="small muted">{L('ui.workspacePicture.pngJpegWebpGifOrSvgPicked2')}</p>
        </div>
        <footer className="modal__foot">
          <button type="button" className="btn btn--ghost btn--sm" disabled={busy} onClick={onClose}>{L('ui.workspacePicture.close')}</button>
        </footer>
      </Modal>
    </div>
  )
}
