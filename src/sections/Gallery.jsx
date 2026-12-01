import { useMemo, useRef, useState } from 'react'
import { ImagePlus, Images, Trash2, Upload } from 'lucide-react'
import { create, destroy, stamp } from '../firebase/app'
import { useApp } from '../lib/context'
import { prepareImage } from '../lib/images'
import { dateKey, formatDate } from '../lib/utils'
import {
  Button, ConfirmDialog, EmptyState, IconButton, Modal, PageHeader, useToast,
} from '../components/UI'

const MAX_UPLOADS_PER_BATCH = 8

export default function Gallery() {
  const { data, me, householdId } = useApp()
  const toast = useToast()
  const inputRef = useRef(null)
  const [uploading, setUploading] = useState(false)
  const [viewing, setViewing] = useState(null)
  const [deleting, setDeleting] = useState(null)

  const photos = useMemo(
    () => [...(data.gallery || [])]
      .filter((photo) => photo.photoURL)
      .sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0)),
    [data.gallery]
  )

  const uploadPhotos = async (event) => {
    const files = [...(event.target.files || [])]
    if (!files.length) return
    if (files.length > MAX_UPLOADS_PER_BATCH) {
      toast(`Choose up to ${MAX_UPLOADS_PER_BATCH} photos at a time`, 'error')
      event.target.value = ''
      return
    }

    setUploading(true)
    let uploaded = 0
    try {
      for (const file of files) {
        const photoURL = await prepareImage(file, { maxDimension: 1440, quality: 0.82 })
        await create(`households/${householdId}/gallery`, {
          photoURL,
          fileName: file.name.slice(0, 120),
          author: me?.uid,
          authorName: me?.name || 'A household member',
          createdAt: stamp(),
        })
        uploaded += 1
      }
      toast(`${uploaded} ${uploaded === 1 ? 'photo' : 'photos'} added to your gallery`)
    } catch (err) {
      toast(uploaded
        ? `${uploaded} photo${uploaded === 1 ? '' : 's'} added; ${err?.message || 'another photo could not be uploaded'}`
        : err?.message || 'Could not add that photo', 'error')
    } finally {
      setUploading(false)
      event.target.value = ''
    }
  }

  const removePhoto = async () => {
    if (!deleting) return false
    try {
      await destroy(`households/${householdId}/gallery/${deleting.id}`)
      setViewing((current) => current?.id === deleting.id ? null : current)
      setDeleting(null)
      toast('Photo removed from the gallery')
      return true
    } catch (err) {
      toast(err?.message || 'Could not remove that photo', 'error')
      return false
    }
  }

  const addButton = (
    <>
      <input
        ref={inputRef}
        className="sr-only"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        onChange={uploadPhotos}
        aria-label="Choose photos to add to your shared gallery"
      />
      <Button icon={uploading ? Images : Upload} disabled={uploading} onClick={() => inputRef.current?.click()}>
        {uploading ? 'Adding photos…' : 'Add photos'}
      </Button>
    </>
  )

  return (
    <>
      <PageHeader
        title="Gallery"
        subtitle="A shared place for the moments you want to keep."
        actions={addButton}
      />
      <div className="gallery-intro">
        <ImagePlus size={17} />
        <span>Photos are resized on this device before they are shared with your household.</span>
      </div>

      {photos.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Images}
            title="Your gallery starts here"
            message="Add a few favorite moments. Every photo you upload will be visible to both of you."
            action={<Button size="sm" icon={Upload} disabled={uploading} onClick={() => inputRef.current?.click()}>Choose photos</Button>}
          />
        </div>
      ) : (
        <div className="gallery-grid">
          {photos.map((photo) => (
            <article className="gallery-card" key={photo.id}>
              <button
                type="button"
                className="gallery-card__image"
                onClick={() => setViewing(photo)}
                aria-label={`View ${photo.fileName || 'shared photo'}, added by ${photo.authorName || 'a household member'}`}
              >
                <img src={photo.photoURL} alt={photo.fileName || 'Shared household memory'} loading="lazy" />
              </button>
              <div className="gallery-card__caption">
                <span>
                  <strong>{photo.authorName || 'A household member'}</strong>
                  <small>{formatDate(dateKey(new Date(Number(photo.createdAt) || Date.now())), { day: 'numeric', month: 'short', year: 'numeric' })}</small>
                </span>
                {photo.author === me?.uid && (
                  <IconButton
                    icon={Trash2}
                    label={`Remove ${photo.fileName || 'photo'}`}
                    className="gallery-card__delete"
                    size={16}
                    onClick={() => setDeleting(photo)}
                  />
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing?.fileName || 'Shared photo'}
        subtitle={viewing ? `Added by ${viewing.authorName || 'a household member'}` : ''}
        size="lg"
      >
        {viewing && (
          <img
            className="gallery-viewer-image"
            src={viewing.photoURL}
            alt={viewing.fileName || 'Shared household memory'}
          />
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={removePhoto}
        title="Remove this photo?"
        message="It will be removed from the shared gallery for both of you."
      />
    </>
  )
}
