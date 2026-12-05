import { Chip } from '@mui/joy'
import moment from 'moment'
import { useTranslation } from 'react-i18next'

import {
  getLevelInfo,
  LEVEL_ACCEPTABLE,
  LEVEL_COLORS,
  LEVEL_DESIRABLE,
  LEVEL_PRE_DUE,
  LEVEL_UNACCEPTABLE,
} from '../utils/ChoreLevels.js'

// Periodic task levels: "Desirable · acceptable in 3d", "Unacceptable · 5d".
// Renders nothing for tasks without levels or not yet due (FR24).
export default function ChoreLevelChip({ chore, size = 'sm', sx }) {
  const { t } = useTranslation('fork')
  const info = getLevelInfo(chore)
  if (!info || info.level === LEVEL_PRE_DUE) return null

  const now = Date.now()
  const span = ms => {
    const days = Math.floor(ms / 86400000)
    if (days >= 1) return t('levels.days', { count: days })
    return t('levels.hours', { count: Math.max(1, Math.floor(ms / 3600000)) })
  }
  const level = t(`levels.name.${info.level}`)
  const label = info.nextAt
    ? t('levels.chip.next', {
        level,
        next: t(`levels.lower.${info.nextLevel}`),
        duration: span(info.nextAt.getTime() - now),
      })
    : t('levels.chip.since', {
        level,
        duration: span(now - info.since.getTime()),
      })

  return (
    <Chip
      size={size}
      variant='soft'
      color={LEVEL_COLORS[info.level]}
      sx={sx}
      data-testid='chore-level-chip'
    >
      {label}
    </Chip>
  )
}

// Task detail page (FR28): the current level and when the next levels start.
export function ChoreLevelDetails({ chore }) {
  const { t } = useTranslation('fork')
  const info = getLevelInfo(chore)
  if (!info) return null

  const now = Date.now()
  const upcoming = [
    [LEVEL_DESIRABLE, info.boundaries.due],
    [LEVEL_ACCEPTABLE, info.boundaries.acceptable],
    [LEVEL_UNACCEPTABLE, info.boundaries.unacceptable],
  ]
    .filter(([, at]) => at.getTime() > now)
    .map(([level, at]) =>
      t('levels.detail.from', {
        level: t(`levels.name.${level}`),
        date: moment(at).format('MMM D'),
      }),
    )

  return (
    <>
      <Chip
        size='md'
        variant='soft'
        color={LEVEL_COLORS[info.level]}
        data-testid='chore-level-current'
      >
        {t(`levels.name.${info.level}`)}
      </Chip>
      {upcoming.length > 0 && (
        <Chip size='md' variant='outlined' color='neutral'>
          {upcoming.join(' · ')}
        </Chip>
      )}
    </>
  )
}

// History list (FR28): the level a completion or skip happened in.
export function HistoryLevelChip({ level }) {
  const { t } = useTranslation('fork')
  if (!LEVEL_COLORS[level]) return null
  return (
    <Chip size='sm' variant='soft' color={LEVEL_COLORS[level]}>
      {t(`levels.name.${level}`)}
    </Chip>
  )
}
