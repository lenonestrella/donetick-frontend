import { useState } from 'react'

import {
  isLevelsEligible,
  levelsPayload,
  validLevels,
} from '../../utils/ChoreLevels.js'
import ChoreLevelsSection from '../ChoreEdit/ChoreLevelsSection'

// Periodic task levels in the quick-add modal. frequency is the modal's repeat
// picker value (null for a one-off task). onEnable runs when levels are turned
// on: the modal clears its deadline, which repeat-from-completion can't have.
export default function useQuickAddLevels(frequency, onEnable) {
  const [levels, setLevels] = useState(null)
  const type = frequency?.frequencyType
  const unit = frequency?.frequencyMetadata?.unit
  const invalid =
    levels !== null &&
    isLevelsEligible(type, unit) &&
    !validLevels(
      type,
      frequency.frequency,
      unit,
      levels.acceptableAfterDays,
      levels.unacceptableAfterDays,
    )

  // Adds the levels to the create request. False while they are invalid.
  const apply = chore => {
    if (invalid) return false
    const sent = levelsPayload(levels, type, unit)
    if (sent.acceptableAfterDays !== null) {
      Object.assign(chore, sent, {
        levels: sent,
        isRolling: true,
        deadlineOffset: null,
      })
    }
    return true
  }

  const section = (
    <ChoreLevelsSection
      frequencyType={type}
      frequency={frequency?.frequency}
      frequencyMetadata={frequency?.frequencyMetadata}
      levels={levels}
      onChange={setLevels}
      onEnable={onEnable}
    />
  )

  return { invalid, apply, reset: () => setLevels(null), section }
}
