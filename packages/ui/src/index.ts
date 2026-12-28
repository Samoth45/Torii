// Entry point of the design system: shadcn/ui primitives restyled with the tokens (T-204) and
// business components (T-203: ThemeToggle, T-205: StatusBadge, SyncIndicator, T-206: work
// components, T-207: navigation and search, T-208: screen states, T-309: work page, T-316: long
// lists, T-310: OfficialLinks, T-311: FilterBar,
// T-312: SectionNav).
export const packageName = '@torii/ui';

export { cn } from './lib/utils.js';
export { focusRing } from './lib/focus.js';
export { AttributionNote } from './components/AttributionNote/AttributionNote.js';
export type { AttributionNoteProps } from './components/AttributionNote/AttributionNote.js';
export { CharacterList } from './components/CharacterList/CharacterList.js';
export type {
  CharacterListProps,
  PersonGroup,
  PersonItem,
} from './components/CharacterList/CharacterList.js';
export { CountrySelect } from './components/CountrySelect/CountrySelect.js';
export type {
  CountrySelectLabels,
  CountrySelectProps,
} from './components/CountrySelect/CountrySelect.js';
export { CoverImage } from './components/CoverImage/CoverImage.js';
export type { CoverImageProps } from './components/CoverImage/CoverImage.js';
export { coverSource, PLACEHOLDER_COVER_URLS } from './components/CoverImage/cover-image.js';
export { BottomTabBar } from './components/BottomTabBar/BottomTabBar.js';
export type { BottomTabBarProps } from './components/BottomTabBar/BottomTabBar.js';
export { EmptyState } from './components/EmptyState/EmptyState.js';
export type { EmptyStateProps } from './components/EmptyState/EmptyState.js';
export { ErrorState } from './components/ErrorState/ErrorState.js';
export type { ErrorStateProps } from './components/ErrorState/ErrorState.js';
export { OfflineState } from './components/OfflineState/OfflineState.js';
export type { OfflineStateProps } from './components/OfflineState/OfflineState.js';
export {
  ScreenSkeleton,
  screenSkeletonVariants,
} from './components/ScreenSkeleton/ScreenSkeleton.js';
export type {
  ScreenSkeletonProps,
  ScreenSkeletonVariant,
} from './components/ScreenSkeleton/ScreenSkeleton.js';
export { StateMessage } from './components/StateMessage/StateMessage.js';
export type {
  StateMessageProps,
  StateMessageSize,
} from './components/StateMessage/StateMessage.js';
export { Footer } from './components/Footer/Footer.js';
export type { FooterLink, FooterProps } from './components/Footer/Footer.js';
export { BRAND_NAME, Logo, LogoMark } from './components/Logo/Logo.js';
export type { LogoProps, LogoVariant } from './components/Logo/Logo.js';
export { SectionNav } from './components/SectionNav/SectionNav.js';
export type { SectionNavItem, SectionNavProps } from './components/SectionNav/SectionNav.js';
export { SearchField } from './components/SearchField/SearchField.js';
export type { SearchFieldLabels, SearchFieldProps } from './components/SearchField/SearchField.js';
export { isTypingTarget, shouldFocusSearch } from './components/SearchField/search-shortcut.js';
export { TopBar } from './components/TopBar/TopBar.js';
export type { TopBarProps } from './components/TopBar/TopBar.js';
export { mainNavKeys } from './lib/nav.js';
export type { LinkComponent, MainNavKey, NavItem } from './lib/nav.js';
export { StatusBadge } from './components/StatusBadge/StatusBadge.js';
export type {
  MediaType,
  StatusBadgeProps,
  StatusLabels,
} from './components/StatusBadge/StatusBadge.js';
export { SyncIndicator } from './components/SyncIndicator/SyncIndicator.js';
export type {
  SyncIndicatorLabels,
  SyncIndicatorProps,
} from './components/SyncIndicator/SyncIndicator.js';
export { WorkCard, WorkCardSkeleton } from './components/WorkCard/WorkCard.js';
export type { WorkCardEntry, WorkCardProps } from './components/WorkCard/WorkCard.js';
export { WorkGrid } from './components/WorkGrid/WorkGrid.js';
export type { WorkGridProps } from './components/WorkGrid/WorkGrid.js';
export { WorkRow, WorkRowList, WorkRowSkeleton } from './components/WorkRow/WorkRow.js';
export type {
  WorkRowListColumns,
  WorkRowListProps,
  WorkRowProps,
} from './components/WorkRow/WorkRow.js';
export { ShowMoreButton, useShowMore } from './components/ShowMore/ShowMore.js';
export type {
  ShowMoreButtonProps,
  ShowMoreLabels,
  ShowMoreState,
} from './components/ShowMore/ShowMore.js';
export { collapseItems } from './components/ShowMore/show-more.js';
export type { CollapsedItems } from './components/ShowMore/show-more.js';
export { OfficialLinks } from './components/OfficialLinks/OfficialLinks.js';
export type {
  OfficialLinkItem,
  OfficialLinksLabels,
  OfficialLinksProps,
} from './components/OfficialLinks/OfficialLinks.js';
export { RelationList } from './components/RelationList/RelationList.js';
export type { RelationItem, RelationListProps } from './components/RelationList/RelationList.js';
export { WhereToWatch } from './components/WhereToWatch/WhereToWatch.js';
export type {
  WatchPlatform,
  WhereToWatchLabels,
  WhereToWatchProps,
  WhereToWatchState,
} from './components/WhereToWatch/WhereToWatch.js';
export { WorkHeader } from './components/WorkHeader/WorkHeader.js';
export type { WorkHeaderBackground, WorkHeaderProps } from './components/WorkHeader/WorkHeader.js';
export { WorkTitle } from './components/WorkTitle/WorkTitle.js';
export type { WorkTitleProps } from './components/WorkTitle/WorkTitle.js';
export { resolveWorkTitle } from './components/WorkTitle/work-title.js';
export type { Locale, ResolvedWorkTitle, WorkTitles } from './components/WorkTitle/work-title.js';
export type { OpenTarget } from './lib/open-target.js';
export { ThemeToggle, themes } from './components/ThemeToggle/ThemeToggle.js';
export type { Theme, ThemeToggleProps } from './components/ThemeToggle/ThemeToggle.js';

export { Badge, badgeVariants } from './primitives/Badge/Badge.js';
export type { BadgeProps } from './primitives/Badge/Badge.js';
export { Button, buttonVariants } from './primitives/Button/Button.js';
export type { ButtonProps } from './primitives/Button/Button.js';
export { Combobox } from './primitives/Combobox/Combobox.js';
export type { ComboboxOption, ComboboxProps } from './primitives/Combobox/Combobox.js';
export {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from './primitives/Command/Command.js';
export type { CommandListProps } from './primitives/Command/Command.js';
export {
  CloseButton,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
} from './primitives/Dialog/Dialog.js';
export type { DialogContentProps } from './primitives/Dialog/Dialog.js';
export {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from './primitives/DropdownMenu/DropdownMenu.js';
export { Input } from './primitives/Input/Input.js';
export type { InputProps } from './primitives/Input/Input.js';
export {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverTrigger,
} from './primitives/Popover/Popover.js';
export { Progress } from './primitives/Progress/Progress.js';
export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from './primitives/Select/Select.js';
export {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from './primitives/Sheet/Sheet.js';
export type { SheetContentProps } from './primitives/Sheet/Sheet.js';
export { Skeleton } from './primitives/Skeleton/Skeleton.js';
export { Switch } from './primitives/Switch/Switch.js';
export { Tabs, TabsContent, TabsList, TabsTrigger } from './primitives/Tabs/Tabs.js';
export { Textarea } from './primitives/Textarea/Textarea.js';
export type { TextareaProps } from './primitives/Textarea/Textarea.js';
export { Toaster, toast } from './primitives/Toast/Toast.js';
export type { ToasterProps } from './primitives/Toast/Toast.js';
export {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from './primitives/Tooltip/Tooltip.js';
export {
  FilterBar,
  FilterGroupLabel,
  FilterSelect,
  FilterTagPicker,
  FilterTextField,
  SegmentedControl,
} from './components/FilterBar/FilterBar.js';
export type {
  FilterBarLabels,
  FilterBarProps,
  FilterChip,
  FilterOption,
  FilterSelectProps,
  FilterTagPickerProps,
  FilterTextFieldProps,
  SegmentedControlProps,
  TagPickerGroup,
} from './components/FilterBar/FilterBar.js';
