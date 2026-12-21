import {
  Activity,
  Box,
  Calculator,
  ChartLine,
  CloudSun,
  History,
  Info,
  LayoutDashboard,
  Lightbulb,
  Settings,
  UserRound,
  Users,
  Wind,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  description: string
}

export interface NavGroup {
  label: string
  items: NavItem[]
}

/**
 * Main pages follow the AirCasa research paper: monitor → forecast → recommend → explore → evaluate.
 * Secondary pages from the earlier build are kept under "More".
 */
export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Main',
    items: [
      { to: '/app', label: 'Overview', icon: LayoutDashboard, description: 'Current conditions, forecast and top recommendation' },
      { to: '/app/rooms', label: 'My Room', icon: Box, description: 'Interactive 3D room with environmental markers' },
      { to: '/app/prediction', label: 'AI Forecast', icon: ChartLine, description: 'Indoor temperature 60 minutes ahead' },
      { to: '/app/guidance', label: 'Recommendations', icon: Lightbulb, description: 'Rule-based ventilation decision support' },
      { to: '/app/what-if', label: 'What-If Simulator', icon: Calculator, description: 'Illustrative input-based scenario analysis' },
      { to: '/app/analytics', label: 'AI Model Analytics', icon: Activity, description: 'Dataset, EDA, training workflow and model evaluation' },
      { to: '/app/about', label: 'About AirCasa', icon: Info, description: 'Project, methods and limitations' },
    ],
  },
  {
    label: 'More',
    items: [
      { to: '/app/environment', label: 'Environmental Data', icon: CloudSun, description: 'Weather, outlook and air quality' },
      { to: '/app/history', label: 'History', icon: History, description: 'Observed values over time' },
      { to: '/app/simulation', label: 'Airflow Lab', icon: Wind, description: 'Illustrative airflow and heat estimates (not validated)' },
      { to: '/app/household', label: 'Household', icon: Users, description: 'Members, roles, comments and activity' },
    ],
  },
  {
    label: 'Account',
    items: [
      { to: '/app/profile', label: 'Profile', icon: UserRound, description: 'Your details and password' },
      { to: '/app/settings', label: 'Settings', icon: Settings, description: 'Preferences, data sources and privacy' },
    ],
  },
]

export const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items)

/** Profile and Settings live in the account menu, so the sidebar shows only the pages. */
export const SIDEBAR_GROUPS: NavGroup[] = NAV_GROUPS.filter((g) => g.label !== 'Account')

/** Bottom bar on phones: the five pages people use most. */
export const TAB_ITEMS: { to: string; label: string }[] = [
  { to: '/app', label: 'Overview' },
  { to: '/app/rooms', label: 'Room' },
  { to: '/app/prediction', label: 'Forecast' },
  { to: '/app/guidance', label: 'Advice' },
  { to: '/app/what-if', label: 'What-if' },
]
