import { useSettings } from '@/context/SettingsContext'
import { useAsync } from '@/hooks/useAsync'
import { getModelResults } from '@/services/mlService'

/** Model evaluation results from the backend, or null when no experiment results are available yet. */
export function useModelResults() {
  const { settings, dataVersion } = useSettings()
  return useAsync(() => getModelResults(settings), [dataVersion, settings.dataMode, settings.apiBaseUrl, settings.mlBackend])
}
