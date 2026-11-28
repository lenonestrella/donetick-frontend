// Fork: Email notifications (see FORK.md). Plain helpers, kept free of React
// and app imports so tests can load them directly.

// Matches nModel.NotificationPlatformEmail in the backend fork.
export const EMAIL_TARGET_TYPE = '100'

// readForkFeatures turns the /fork/features response into a feature map.
// Any failure (older backend without the endpoint, offline, bad JSON) means
// every fork feature is off, so the UI stays exactly upstream's.
export const readForkFeatures = async request => {
  try {
    const response = await request()
    if (!response?.ok) return {}
    const data = await response.json()
    return data && typeof data === 'object' ? data : {}
  } catch {
    return {}
  }
}

// Email can be picked only when the server has the feature on and the user
// has an address to send to (child accounts have none).
export const canPickEmail = (features, userProfile) =>
  Boolean(features?.emailNotifications && userProfile?.email)
