const SUPPORTED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

/**
 * Validate and compress an uploaded image in the browser before saving it in
 * Realtime Database. Square crops are used for avatars; gallery images keep
 * their original aspect ratio.
 */
export function prepareImage(file, {
  maxBytes = 8 * 1024 * 1024,
  maxDimension = 256,
  quality = 0.82,
  square = false,
} = {}) {
  if (!file) return Promise.reject(new Error('Choose an image first'))
  if (!SUPPORTED_IMAGE_TYPES.has(file.type)) return Promise.reject(new Error('Choose a JPG, PNG, or WebP image'))
  if (file.size > maxBytes) return Promise.reject(new Error('Choose an image smaller than 8 MB'))

  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read that image'))
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Could not read that image'))
        return
      }
      const image = new Image()
      image.onerror = () => reject(new Error('That image could not be opened'))
      image.onload = () => {
        if (!image.width || !image.height) {
          reject(new Error('That image has invalid dimensions'))
          return
        }

        const canvas = document.createElement('canvas')
        const context = canvas.getContext('2d')
        if (!context) {
          reject(new Error('Image processing is unavailable in this browser'))
          return
        }
        if (square) {
          canvas.width = maxDimension
          canvas.height = maxDimension
          context.fillStyle = '#ffffff'
          context.fillRect(0, 0, canvas.width, canvas.height)
          const scale = Math.max(maxDimension / image.width, maxDimension / image.height)
          const width = image.width * scale
          const height = image.height * scale
          context.drawImage(image, (maxDimension - width) / 2, (maxDimension - height) / 2, width, height)
        } else {
          const scale = Math.min(1, maxDimension / Math.max(image.width, image.height))
          canvas.width = Math.max(1, Math.round(image.width * scale))
          canvas.height = Math.max(1, Math.round(image.height * scale))
          context.fillStyle = '#ffffff'
          context.fillRect(0, 0, canvas.width, canvas.height)
          context.drawImage(image, 0, 0, canvas.width, canvas.height)
        }

        try {
          resolve(canvas.toDataURL('image/jpeg', quality))
        } catch {
          reject(new Error('Could not process that image'))
        }
      }
      image.src = reader.result
    }
    reader.readAsDataURL(file)
  })
}
