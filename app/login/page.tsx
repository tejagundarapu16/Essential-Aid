"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useMemo, useState, useEffect } from "react"
import { ArrowRight, Check, LifeBuoy, Mail, RefreshCw, AlertCircle, CheckCircle2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Field, Input } from "@/components/ui/field"
import { OtpInput } from "@/components/auth/otp-input"
import { EmailInput } from "@/components/auth/email-input"
import { cn } from "@/lib/utils"
import { useStore } from "@/lib/store"
import { ROLE_META, ROLE_ORDER } from "@/lib/roles"
import type { Role } from "@/lib/types"

type AuthMode = "login" | "signup"

export default function LoginPage() {
  const router = useRouter()
  const { loginUser, requestVerificationCode } = useStore()
  const [mode, setMode] = useState<AuthMode>("login")
  const [selectedRole, setSelectedRole] = useState<Role>("donor")
  const [name, setName] = useState("")
  const [location, setLocation] = useState("")
  const [identifier, setIdentifier] = useState("")

  // OTP Flow States
  const [step, setStep] = useState<"input" | "verify">("input")
  const [verificationCode, setVerificationCode] = useState("")
  const [maskedDestination, setMaskedDestination] = useState("")
  const [cooldown, setCooldown] = useState(0)

  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isBusy, setIsBusy] = useState(false)

  const selectedRoleMeta = ROLE_META[selectedRole]

  // Cooldown countdown timer effect
  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => clearInterval(timer)
  }, [cooldown])

  const helperText = useMemo(() => {
    return mode === "signup"
      ? `Create a ${selectedRoleMeta.short.toLowerCase()} account and verify the exact email address you entered.`
      : `Sign in with the exact email address on file for your account.`
  }, [mode, selectedRoleMeta.short])

  async function handleSendCode() {
    setError(null)
    setStatus(null)

    const trimmedIdentifier = identifier.trim()
    if (!trimmedIdentifier) {
      setError("Enter a valid email address.")
      return
    }
    if (mode === "signup" && !name.trim()) {
      setError("Enter your full name to create the account.")
      return
    }
    if (mode === "signup" && !location.trim()) {
      setError("Enter a location for the new account.")
      return
    }

    setIsBusy(true)

    try {
      // 1. Ensure user is registered/prepared in store state for login session sync
      requestVerificationCode({
        mode,
        role: selectedRole,
        method: "email",
        identifier: trimmedIdentifier,
        name: name.trim() || undefined,
        location: location.trim() || undefined,
      })

      // 2. Dispatch secure OTP via backend REST API
      const res = await fetch("/api/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: trimmedIdentifier,
          type: "email",
        }),
      })

      const data = await res.json()

      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to send verification code.")
      }

      setMaskedDestination(data.maskedIdentifier || trimmedIdentifier)
      setCooldown(data.cooldownRemainingSeconds || 60)
      setVerificationCode("")
      setStep("verify")
      setStatus(`OTP sent successfully to ${data.maskedIdentifier || trimmedIdentifier}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to start verification.")
    } finally {
      setIsBusy(false)
    }
  }

  async function handleVerifyAndContinue(codeToVerify?: string) {
    const code = codeToVerify || verificationCode
    if (!code || code.length !== 6) {
      setError("Enter the complete 6-digit OTP code.")
      return
    }

    setError(null)
    setStatus(null)
    setIsBusy(true)

    try {
      // Call backend REST API for cryptographically secure OTP verification
      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: identifier.trim(),
          otp: code,
        }),
      })

      const data = await res.json()

      if (!res.ok || !data.success) {
        throw new Error(data.message || "Invalid or expired OTP code.")
      }

      setStatus(data.message || "OTP verified successfully!")

      // Update session active role & user context
      loginUser({
        identifier: identifier.trim(),
        role: selectedRole,
        name: name.trim() || undefined,
        location: location.trim() || undefined,
      })

      // Navigate directly to portal dashboard
      router.push("/dashboard")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to verify the code.")
    } finally {
      setIsBusy(false)
    }
  }

  async function handleResendCode() {
    if (cooldown > 0 || isBusy) return
    setError(null)
    setStatus(null)
    setIsBusy(true)

    try {
      const res = await fetch("/api/auth/resend-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: identifier.trim(),
          type: "email",
        }),
      })

      const data = await res.json()

      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to resend OTP code.")
      }

      setVerificationCode("")
      setCooldown(data.cooldownRemainingSeconds || 60)
      setStatus(`New OTP sent successfully to ${data.maskedIdentifier || maskedDestination}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to resend OTP code.")
    } finally {
      setIsBusy(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-card">
      <header className="border-b border-border">
        <div className="mx-auto flex h-16 max-w-5xl items-center px-4">
          <Link href="/" className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <LifeBuoy className="size-5" />
            </span>
            <span className="text-lg font-semibold tracking-tight">
              Essential<span className="text-primary">Aid</span>
            </span>
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-2xl">
          <div className="text-center">
            <h1 className="font-serif text-3xl font-semibold tracking-tight">
              {mode === "signup" ? "Create your account" : "Sign in to your portal"}
            </h1>
            <p className="mt-2 text-muted-foreground">
              Use your email address to receive a secure OTP code before entering the platform.
            </p>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-2 rounded-xl border border-border bg-background p-1">
            {(["login", "signup"] as AuthMode[]).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => {
                  setMode(item)
                  setStep("input")
                  setError(null)
                  setStatus(null)
                }}
                className={cn(
                  "rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  mode === item ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {item === "login" ? "Login" : "Sign up"}
              </button>
            ))}
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {ROLE_ORDER.map((role) => {
              const meta = ROLE_META[role]
              const isActive = selectedRole === role
              return (
                <button
                  key={role}
                  type="button"
                  onClick={() => setSelectedRole(role)}
                  className={cn(
                    "flex items-start gap-3 rounded-xl border p-4 text-left transition-all",
                    isActive
                      ? "border-primary bg-primary/5 ring-2 ring-primary/20"
                      : "border-border bg-background hover:border-primary/40",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-10 shrink-0 items-center justify-center rounded-lg",
                      isActive ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
                    )}
                  >
                    <meta.icon className="size-5" />
                  </span>
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">{meta.short}</span>
                      {isActive && <Check className="size-4 text-primary" />}
                    </div>
                    <p className="mt-1 text-sm leading-snug text-muted-foreground">{meta.description}</p>
                  </div>
                </button>
              )
            })}
          </div>

          <Card className="mt-6 border-border bg-background shadow-sm">
            <CardContent className="flex flex-col gap-4 py-6">
              {step === "input" ? (
                <>
                  <div className="space-y-4">
                    {mode === "signup" && (
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Full name">
                          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
                        </Field>
                        <Field label="Location">
                          <Input
                            value={location}
                            onChange={(e) => setLocation(e.target.value)}
                            placeholder="City or neighborhood"
                          />
                        </Field>
                      </div>
                    )}

                    <EmailInput
                      value={identifier}
                      onChange={(e) => {
                        setIdentifier(e.target.value)
                        setError(null)
                      }}
                      error={error}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault()
                          void handleSendCode()
                        }
                      }}
                    />
                  </div>

                  <div className="rounded-xl border border-dashed border-border bg-muted/30 p-4 text-sm text-muted-foreground">
                    <div className="flex items-center gap-2 font-medium text-foreground">
                      <Mail className="size-4 text-primary" />
                      Email Verification required
                    </div>
                    <p className="mt-2">{helperText}</p>
                  </div>

                  {status && (
                    <div className="flex items-center gap-2 text-sm text-emerald-600 font-medium bg-emerald-50 dark:bg-emerald-950/30 p-3 rounded-lg border border-emerald-200">
                      <CheckCircle2 className="size-4 shrink-0" />
                      {status}
                    </div>
                  )}
                  {error && (
                    <div className="flex items-center gap-2 text-sm text-destructive font-medium bg-destructive/10 p-3 rounded-lg border border-destructive/20">
                      <AlertCircle className="size-4 shrink-0" />
                      {error}
                    </div>
                  )}

                  <Button size="lg" onClick={handleSendCode} disabled={isBusy || !identifier.trim()} className="w-full font-semibold shadow">
                    {isBusy ? (
                      <>
                        <RefreshCw className="mr-2 size-4 animate-spin" /> Requesting OTP...
                      </>
                    ) : (
                      <>
                        Send OTP Code <ArrowRight className="ml-2 size-4" />
                      </>
                    )}
                  </Button>
                </>
              ) : (
                <div className="space-y-6 text-center py-2">
                  <div>
                    <h2 className="text-xl font-bold tracking-tight">Verify Email OTP</h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Enter the 6-digit code sent to your email address.
                    </p>
                  </div>

                  <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm font-medium text-foreground">
                    OTP sent successfully to <span className="font-bold text-primary">{maskedDestination}</span>
                  </div>

                  <div className="py-2">
                    <OtpInput
                      value={verificationCode}
                      onChange={(val) => {
                        setVerificationCode(val)
                        setError(null)
                      }}
                      onComplete={(code) => void handleVerifyAndContinue(code)}
                      disabled={isBusy}
                      hasError={!!error}
                    />
                  </div>

                  {status && (
                    <div className="flex items-center justify-center gap-2 text-sm text-emerald-600 font-medium bg-emerald-50 dark:bg-emerald-950/30 p-3 rounded-lg border border-emerald-200">
                      <CheckCircle2 className="size-4 shrink-0" />
                      {status}
                    </div>
                  )}
                  {error && (
                    <div className="flex items-center justify-center gap-2 text-sm text-destructive font-medium bg-destructive/10 p-3 rounded-lg border border-destructive/20">
                      <AlertCircle className="size-4 shrink-0" />
                      {error}
                    </div>
                  )}

                  <div className="space-y-3">
                    <Button
                      size="lg"
                      className="w-full font-semibold shadow"
                      onClick={() => void handleVerifyAndContinue()}
                      disabled={isBusy || verificationCode.length !== 6}
                    >
                      {isBusy ? (
                        <>
                          <RefreshCw className="mr-2 size-4 animate-spin" /> Verifying...
                        </>
                      ) : (
                        "Verify OTP"
                      )}
                    </Button>

                    <div className="flex items-center justify-between text-xs sm:text-sm text-muted-foreground">
                      <button
                        type="button"
                        onClick={() => {
                          setStep("input")
                          setVerificationCode("")
                          setError(null)
                          setStatus(null)
                        }}
                        className="font-medium hover:text-foreground underline transition-colors"
                      >
                        Change Email
                      </button>

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={handleResendCode}
                        disabled={cooldown > 0 || isBusy}
                        className="font-semibold text-primary hover:text-primary/80"
                      >
                        {cooldown > 0 ? (
                          `Resend OTP in ${cooldown}s`
                        ) : (
                          <>
                            <RefreshCw className="mr-1.5 size-3.5" /> Resend OTP
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  )
}
