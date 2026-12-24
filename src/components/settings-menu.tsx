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

/**
 * Applies the theme at once and keeps it in the cookie for the server to render, as long as Paraglide keeps the locale;
 * `system` deletes the cookie.
 */
const setTheme = (theme: string) => {
  const isSystem = theme === 'system'
  document.cookie = `${THEME_COOKIE_NAME}=${theme}; path=/; max-age=${isSystem ? 0 : cookieMaxAge}; samesite=lax`
  if (isSystem) delete document.documentElement.dataset.theme
  else document.documentElement.dataset.theme = theme
}

/** Mounts only while the menu is open, so in the browser alone, and reads the theme shown from the page itself. */
const ThemePicker = () => (
  <DropdownMenuRadioGroup defaultValue={document.documentElement.dataset.theme ?? 'system'} onValueChange={setTheme}>
    <DropdownMenuLabel>{m.theme()}</DropdownMenuLabel>
    <DropdownMenuRadioItem value="light">{m.light()}</DropdownMenuRadioItem>
    <DropdownMenuRadioItem value="dark">{m.dark()}</DropdownMenuRadioItem>
    <DropdownMenuRadioItem value="system">{m.system()}</DropdownMenuRadioItem>
  </DropdownMenuRadioGroup>
)

/** The menu a person picks the language and the theme from. Picking a language reloads the page. */
export const SettingsMenu = () => (
  <SidebarMenu>
    <SidebarMenuItem>
      <DropdownMenu>
        <DropdownMenuTrigger render={<SidebarMenuButton />}>
          <SettingsIcon />
          {m.settings()}
        </DropdownMenuTrigger>
        <DropdownMenuContent>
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
