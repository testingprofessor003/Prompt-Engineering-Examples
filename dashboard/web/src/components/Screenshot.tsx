import { useRef } from 'react'

/** A thumbnail that enlarges in place; closes with the button, Escape, or a click outside the image. */
export function Screenshot({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const dialog = useRef<HTMLDialogElement>(null)

  return (
    <>
      <button type="button" className={`shot-thumb ${className ?? ''}`} onClick={() => dialog.current?.showModal()}>
        <img src={src} alt={alt} loading="lazy" />
      </button>
      <dialog
        ref={dialog}
        className="shot-dialog"
        aria-label={alt}
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close()
        }}
      >
        <button type="button" className="btn shot-close" onClick={() => dialog.current?.close()}>
          Close ✕
        </button>
        <img src={src} alt={alt} loading="lazy" />
      </dialog>
    </>
  )
}
