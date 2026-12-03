import { Option, Typography } from '@mui/joy'
import PropTypes from 'prop-types'
import { useTranslation } from 'react-i18next'

import {
  canPickEmail,
  EMAIL_TARGET_TYPE,
} from '@/fork/notifications/emailChannel'
import { useForkFeatures } from '@/fork/queries/useForkFeatures'
import { useUserProfile } from '@/queries/UserQueries'

// Email entry for the notification channel Select. Renders nothing unless the
// server has email notifications on and the user has an email address.
export const EmailChannelOption = () => {
  const { t } = useTranslation('fork')
  const { data: features } = useForkFeatures()
  const { data: userProfile } = useUserProfile()
  if (!canPickEmail(features, userProfile)) return null
  return (
    <Option value={EMAIL_TARGET_TYPE}>{t('notifications.email.option')}</Option>
  )
}

// Shown under the Select while Email is chosen: where the emails will go.
export const EmailTargetInfo = ({ target }) => {
  const { t } = useTranslation('fork')
  const { data: userProfile } = useUserProfile()
  if (target !== EMAIL_TARGET_TYPE) return null
  return (
    <Typography level='body-sm'>
      {userProfile?.email
        ? t('notifications.email.sentTo', { email: userProfile.email })
        : t('notifications.email.noEmail')}
    </Typography>
  )
}

EmailTargetInfo.propTypes = {
  target: PropTypes.string.isRequired,
}
