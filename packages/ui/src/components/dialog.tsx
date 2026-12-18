import * as React from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "../lib/cn"
import { X } from "lucide-react"

const dialogVariants = cva(
  "fixed inset-0 z-50 flex items-end justify-center md:items-center",
  {
    variants: {
      variant: {
        default: "",
        fullscreen: "p-0",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

const overlayVariants = cva(
  // The overlay fades in rather than snapping on. `transition-opacity` did
  // nothing here — the node is mounted at its final opacity — so this needed
  // to be a keyframe, not a transition.
  "fixed inset-0 z-50 bg-black/50 backdrop-blur-sm animate-overlay-in",
  {
    variants: {
      variant: {
        default: "",
        fullscreen: "bg-black/80",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

const contentVariants = cva(
  [
    // A modal is the topmost surface in the app, so it takes the top of the
    // elevation scale (xl) and one radius step above a Card (xl vs lg) — the
    // two together are what make it read as floating over the page rather
    // than pasted onto it.
    "relative bg-card text-card-foreground rounded-xl shadow-xl",
    "max-h-[90vh] overflow-hidden animate-dialog-in",
  ],
  {
    variants: {
      variant: {
        default: "w-full max-w-md mx-4 max-md:mx-0 max-md:max-w-none max-md:rounded-b-none max-md:rounded-t-2xl max-md:max-h-[92dvh] max-md:animate-sheet-up max-md:pb-[env(safe-area-inset-bottom)]",
        fullscreen: "w-full h-full max-w-none mx-0 rounded-none",
        large: "w-full max-w-2xl mx-4 max-md:mx-0 max-md:max-w-none max-md:rounded-b-none max-md:rounded-t-2xl max-md:max-h-[92dvh] max-md:animate-sheet-up max-md:pb-[env(safe-area-inset-bottom)]",
        xlarge: "w-full max-w-4xl mx-4 max-md:mx-0 max-md:max-w-none max-md:rounded-b-none max-md:rounded-t-2xl max-md:max-h-[92dvh] max-md:animate-sheet-up max-md:pb-[env(safe-area-inset-bottom)]",
      },
      size: {
        default: "",
        sm: "max-w-sm",
        lg: "max-w-lg",
        xl: "max-w-xl",
        "2xl": "max-w-2xl",
        "3xl": "max-w-3xl",
        "4xl": "max-w-4xl",
        "5xl": "max-w-5xl",
        "6xl": "max-w-6xl",
        "7xl": "max-w-7xl",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface DialogProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof dialogVariants> {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** Whether pressing Escape closes the dialog. Defaults to true; set to
   * false for blocking gates (e.g. ChecklistGateDialog) that must not be
   * dismissible via Escape. */
  closeOnEscape?: boolean
  /** Where focus goes when the dialog opens; call `event.preventDefault()` to keep Radix from focusing the first control. */
  onOpenAutoFocus?: (event: Event) => void
}

const DialogTitleContext = React.createContext<string | undefined>(undefined)

/**
 * Built on the same Radix primitive as Sheet and rendered in a portal, so a
 * dialog opened while a Sheet (or another dialog) is open sits above it and
 * takes over focus, clicks and scrolling. Radix Content is the full-screen
 * container; the visible panel is DialogContent.
 */
const Dialog = React.forwardRef<HTMLDivElement, DialogProps>(
  (
    { className, variant, open = false, onOpenChange, closeOnEscape = true, onOpenAutoFocus, children, onClick, ...props },
    ref
  ) => {
    const titleId = React.useId()

    return (
      <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className={cn(overlayVariants({ variant }))} />
          <DialogPrimitive.Content
            ref={ref}
            data-dialog-root=""
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={undefined}
            {...props}
            onOpenAutoFocus={onOpenAutoFocus}
            className={cn(dialogVariants({ variant }), "outline-none", className)}
            onEscapeKeyDown={(event) => {
              if (!closeOnEscape) event.preventDefault()
            }}
            // The container fills the screen, so anything "outside" is a toast.
            onInteractOutside={(event) => event.preventDefault()}
            onClick={(event) => {
              onClick?.(event)
              // Only a click on the empty area around the panel closes it.
              if (event.target === event.currentTarget) onOpenChange?.(false)
            }}
          >
            <DialogTitleContext.Provider value={titleId}>
              {children}
            </DialogTitleContext.Provider>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    )
  }
)
Dialog.displayName = "Dialog"

export interface DialogContentProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof contentVariants> {
  onClose?: () => void
  showCloseButton?: boolean
}

const DialogContent = React.forwardRef<HTMLDivElement, DialogContentProps>(
  ({ className, variant, size, onClose, showCloseButton = true, children, ...props }, ref) => (
    <div
      ref={ref}
      className={cn(contentVariants({ variant, size, className }))}
      onClick={(e) => e.stopPropagation()}
      {...props}
    >
      {showCloseButton && onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          // 44px touch target.
          className="absolute top-2 right-2 inline-flex h-11 w-11 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 ease-out hover:bg-accent hover:text-foreground active:bg-gray-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/35 focus-visible:ring-offset-1 ring-offset-background disabled:pointer-events-none"
        >
          <X className="h-4 w-4" />
          <span className="sr-only">Close</span>
        </button>
      )}
      {children}
    </div>
  )
)
DialogContent.displayName = "DialogContent"

const DialogHeader = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("flex flex-col space-y-1 text-center sm:text-left p-6", className)}
    {...props}
  />
))
DialogHeader.displayName = "DialogHeader"

const DialogFooter = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    // `gap-2` rather than `sm:space-x-2`: the stacked mobile layout previously
    // had no gap at all between its buttons.
    className={cn("flex flex-col-reverse gap-2 sm:flex-row sm:justify-end p-6 pt-0", className)}
    {...props}
  />
))
DialogFooter.displayName = "DialogFooter"

const DialogTitle = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLHeadingElement>
>(({ className, id, ...props }, ref) => {
  const contextTitleId = React.useContext(DialogTitleContext)
  return (
    <h2
      ref={ref}
      id={id ?? contextTitleId}
      className={cn("text-lg font-semibold leading-tight tracking-tight", className)}
      {...props}
    />
  )
})
DialogTitle.displayName = "DialogTitle"

const DialogDescription = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => (
  <p
    ref={ref}
    className={cn("text-sm leading-normal text-muted-foreground", className)}
    {...props}
  />
))
DialogDescription.displayName = "DialogDescription"

export { Dialog, DialogContent, DialogHeader, DialogFooter, DialogTitle, DialogDescription, dialogVariants, contentVariants }
