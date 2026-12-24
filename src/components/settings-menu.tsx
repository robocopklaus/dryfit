import { SettingsIcon } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu.tsx'
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar.tsx'
import { m } from '@/paraglide/messages.js'
import { cookieMaxAge, getLocale, locales, setLocale } from '@/paraglide/runtime.js'

/** Holds the picked theme, `light` or `dark`, and is missing while DryFit follows the system. */
export const THEME_COOKIE_NAME = 'dryfit_theme'

type Theme = 'light' | 'dark' | 'system'

/** Shows the page in the theme the cookie holds, or without one in the system's. */
export const applyPickedTheme = () => {
  const [, theme] = new RegExp(`(?:^|; )${THEME_COOKIE_NAME}=(light|dark)(?:;|$)`).exec(document.cookie) ?? []
  if (theme) document.documentElement.dataset.theme = theme
  else delete document.documentElement.dataset.theme
}

/** Keeps the theme in the cookie as long as Paraglide keeps the locale; `system` deletes the cookie. */
const pickTheme = (theme: Theme) => {
  document.cookie = `${THEME_COOKIE_NAME}=${theme}; path=/; max-age=${theme === 'system' ? 0 : cookieMaxAge}; samesite=lax`
  applyPickedTheme()
}

/** A component of its own, as it mounts only while the menu is open, so in the browser alone, where it can read the page. */
const ThemePicker = () => (
  <DropdownMenuRadioGroup defaultValue={document.documentElement.dataset.theme ?? 'system'} onValueChange={pickTheme}>
    <DropdownMenuLabel>{m.theme()}</DropdownMenuLabel>
    <DropdownMenuRadioItem value="light">{m.light()}</DropdownMenuRadioItem>
    <DropdownMenuRadioItem value="dark">{m.dark()}</DropdownMenuRadioItem>
    <DropdownMenuRadioItem value="system">{m.system()}</DropdownMenuRadioItem>
  </DropdownMenuRadioGroup>
)

export const SettingsMenu = () => (
  <SidebarMenu>
    <SidebarMenuItem>
      <DropdownMenu>
        <DropdownMenuTrigger render={<SidebarMenuButton />}>
          <SettingsIcon />
          {m.settings()}
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          {/* Setting another locale reloads the page. */}
          <DropdownMenuRadioGroup value={getLocale()} onValueChange={locale => void setLocale(locale)}>
            <DropdownMenuLabel>{m.language()}</DropdownMenuLabel>
            {locales.map(locale => (
              <DropdownMenuRadioItem key={locale} value={locale} lang={locale}>
                {new Intl.DisplayNames(locale, { type: 'language' }).of(locale)}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <ThemePicker />
        </DropdownMenuContent>
      </DropdownMenu>
    </SidebarMenuItem>
  </SidebarMenu>
)
