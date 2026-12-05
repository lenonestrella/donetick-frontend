import {
  Box,
  FormControl,
  FormHelperText,
  FormLabel,
  Input,
  Switch,
  Typography,
} from '@mui/joy'
import moment from 'moment'
import { useTranslation } from 'react-i18next'

import {
  isLevelsEligible,
  levelsMaxIntervalDays,
  previewLevels,
  validLevels,
} from '../../utils/ChoreLevels.js'

// Periodic task levels in the task editor (FR26). levels is null (off) or
// { acceptableAfterDays, unacceptableAfterDays }. Only shown for repeat types
// that can carry levels; turning it on makes the task repeat from completion.
export default function ChoreLevelsSection({
  error,
  frequency,
  frequencyMetadata,
  frequencyType,
  levels,
  onChange,
  onEnable,
}) {
  const { t } = useTranslation('fork')
  const unit = frequencyMetadata?.unit
  if (!isLevelsEligible(frequencyType, unit)) return null

  const maxInterval = levelsMaxIntervalDays(frequencyType, frequency, unit)
  const enabled = levels !== null
  const x = levels?.acceptableAfterDays
  const y = levels?.unacceptableAfterDays
  const valid = enabled && validLevels(frequencyType, frequency, unit, x, y)
  const preview = valid
    ? previewLevels({
        frequencyType,
        frequency,
        unit,
        timezone: frequencyMetadata?.timezone,
        x,
        y,
      })
    : null
  const day = date => moment(date).format('MMM D')
  const setDay = key => event => {
    const value = event.target.value === '' ? null : Number(event.target.value)
    onChange({ ...levels, [key]: value })
  }

  return (
    <Box data-testid='chore-levels-section' sx={{ mt: 2 }}>
      <FormControl
        orientation='horizontal'
        sx={{ justifyContent: 'space-between', gap: 2 }}
      >
        <Box>
          <FormLabel>{t('levels.editor.title')}</FormLabel>
          <FormHelperText>{t('levels.editor.help')}</FormHelperText>
        </Box>
        <Switch
          checked={enabled}
          onChange={event => {
            if (!event.target.checked) {
              onChange(null)
              return
            }
            onChange({
              acceptableAfterDays: maxInterval * 2,
              unacceptableAfterDays: maxInterval * 4 + 2,
            })
            onEnable?.()
          }}
          slotProps={{ input: { 'aria-label': t('levels.editor.title') } }}
        />
      </FormControl>

      {enabled && (
        <Box sx={{ mt: 1.5, display: 'flex', flexDirection: 'column', gap: 1 }}>
          <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
            <FormControl error={Boolean(error)}>
              <FormLabel>{t('levels.editor.acceptableAfter')}</FormLabel>
              <Input
                type='number'
                value={x ?? ''}
                onChange={setDay('acceptableAfterDays')}
                slotProps={{ input: { min: maxInterval + 1, step: 1 } }}
                sx={{ width: 140 }}
              />
            </FormControl>
            <FormControl error={Boolean(error)}>
              <FormLabel>{t('levels.editor.unacceptableAfter')}</FormLabel>
              <Input
                type='number'
                value={y ?? ''}
                onChange={setDay('unacceptableAfterDays')}
                slotProps={{ input: { min: (x || maxInterval) + 1, step: 1 } }}
                sx={{ width: 140 }}
              />
            </FormControl>
          </Box>
          {valid ? (
            <Typography level='body-sm' textColor='text.tertiary'>
              {t('levels.editor.preview', {
                desirable: day(preview.due),
                acceptable: day(preview.acceptable),
                unacceptable: day(preview.unacceptable),
              })}
            </Typography>
          ) : (
            <Typography level='body-sm' color='danger'>
              {error || t('levels.editor.invalid', { min: maxInterval })}
            </Typography>
          )}
          <Typography level='body-xs' textColor='text.tertiary'>
            {t('levels.editor.rolling')}
          </Typography>
        </Box>
      )}
    </Box>
  )
}
