"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Cloud,
  ExternalLink,
  KeyRound,
  Loader2,
  LogOut,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  describeGitHubError,
  loginWithGitHubToken,
  syncAccount,
  type AccountSyncResult,
  type AccountSyncStatus,
  type GitHubAccount,
} from "@/lib/account-sync";
import type { GameEntry } from "@/lib/gaming-diary-types";

const TOKEN_CREATE_URL =
  "https://github.com/settings/tokens/new?scopes=gist&description=VideoGameJournal";

function formatSyncTime(value: string | null): string {
  if (!value) return "ещё не синхронизировалось";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "неизвестно";
  return date.toLocaleString("ru-RU", {
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function AccountSyncDialog({
  open,
  onOpenChange,
  account,
  entries,
  status,
  onAuthResult,
  onLogout,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  account: GitHubAccount | null;
  entries: GameEntry[];
  status: AccountSyncStatus;
  onAuthResult: (result: AccountSyncResult, fromLogin: boolean) => void;
  onLogout: () => void;
}) {
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setError(null);
      setBusy(false);
    }
    onOpenChange(next);
  };

  const handleLogin = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanToken = token.trim();
    if (!cleanToken) {
      setError("Введите токен GitHub");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await loginWithGitHubToken(cleanToken, entries);
      onAuthResult(result, true);
      setToken("");
      toast.success(`Вы вошли как ${result.account.login}`);
      handleOpenChange(false);
    } catch (loginError) {
      const message = describeGitHubError(loginError);
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  const handleSync = async () => {
    if (!account) return;
    setBusy(true);
    setError(null);
    try {
      const result = await syncAccount(account, entries);
      onAuthResult(result, false);
      toast.success(`Синхронизировано записей: ${result.entries.length}`);
    } catch (syncError) {
      const message = describeGitHubError(syncError);
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = () => {
    onLogout();
    setError(null);
    setToken("");
    toast("Вы вышли из аккаунта — записи остались на этом устройстве");
    handleOpenChange(false);
  };

  const syncing = busy || status === "syncing";

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        {account ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Cloud className="h-5 w-5" aria-hidden /> Аккаунт GitHub
              </DialogTitle>
              <DialogDescription>
                Список игр сохраняется в вашем приватном Gist и подтягивается
                на других устройствах после входа с тем же токеном.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div className="flex items-center gap-3 rounded-xl border bg-card p-4">
                {account.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={account.avatarUrl}
                    alt=""
                    className="h-11 w-11 rounded-full border"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="grid h-11 w-11 place-items-center rounded-full bg-primary/10 text-primary">
                    <Cloud className="h-5 w-5" aria-hidden />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate font-semibold">
                    {account.name ?? account.login}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    @{account.login}
                    {account.name ? " · синхронизация через GitHub Gist" : ""}
                  </p>
                </div>
              </div>

              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
                <dt className="text-muted-foreground">Записей в дневнике</dt>
                <dd className="tabular-nums">{entries.length}</dd>
                <dt className="text-muted-foreground">Последняя синхронизация</dt>
                <dd>{formatSyncTime(account.lastSyncedAt)}</dd>
                <dt className="text-muted-foreground">Статус</dt>
                <dd className="flex items-center gap-1.5">
                  {status === "syncing" ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                      Синхронизация…
                    </>
                  ) : status === "error" ? (
                    <span className="text-destructive">Ошибка синхронизации</span>
                  ) : status === "synced" ? (
                    "Всё сохранено"
                  ) : (
                    "Ожидание"
                  )}
                </dd>
              </dl>

              <p className="text-xs text-muted-foreground">
                Изменения автоматически отправляются в Gist через пару секунд
                после правки. Чтобы получить список на другом устройстве,
                войдите там с тем же токеном — записи объединятся.
              </p>

              {error && (
                <Alert variant="destructive">
                  <AlertTriangle aria-hidden />
                  <AlertTitle>Не удалось синхронизировать</AlertTitle>
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
            </div>

            <DialogFooter className="flex-col gap-2 sm:flex-row">
              <Button
                type="button"
                variant="outline"
                onClick={handleLogout}
                disabled={busy}
              >
                <LogOut aria-hidden /> Выйти
              </Button>
              <Button type="button" onClick={handleSync} disabled={syncing}>
                {syncing ? (
                  <Loader2 className="animate-spin" aria-hidden />
                ) : (
                  <RefreshCw aria-hidden />
                )}
                Синхронизировать сейчас
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Cloud className="h-5 w-5" aria-hidden /> Вход в аккаунт
              </DialogTitle>
              <DialogDescription>
                Чтобы переносить дневник между устройствами, войдите через
                GitHub. Список хранится в вашем приватном Gist, а вход
                выполняется по личному токену — сервер приложения не нужен.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-2 rounded-xl border bg-muted/30 p-4 text-sm">
                <p className="flex items-center gap-2 font-medium">
                  <KeyRound className="h-4 w-4 text-primary" aria-hidden />
                  Как получить токен
                </p>
                <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">
                  <li>
                    Откройте{" "}
                    <a
                      href={TOKEN_CREATE_URL}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-primary underline-offset-4 hover:underline"
                    >
                      создание токена GitHub
                      <ExternalLink className="ml-1 inline h-3 w-3" aria-hidden />
                    </a>{" "}
                    — право <code className="text-xs">gist</code> уже выбрано.
                  </li>
                  <li>Нажмите «Generate token» и скопируйте новый токен.</li>
                  <li>Вставьте его ниже и войдите — на всех устройствах тоже.</li>
                </ol>
              </div>

              <div className="space-y-2">
                <Label htmlFor="github-token">Токен GitHub</Label>
                <Input
                  id="github-token"
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  value={token}
                  placeholder="ghp_… или github_pat_…"
                  onChange={(event) => setToken(event.target.value)}
                  disabled={busy}
                />
                <p className="text-xs text-muted-foreground">
                  Токен хранится только в этом браузере (localStorage) и
                  используется для доступа к вашим Gist. Его можно отозвать в
                  настройках GitHub в любой момент.
                </p>
              </div>

              {error && (
                <Alert variant="destructive">
                  <AlertTriangle aria-hidden />
                  <AlertTitle>Не удалось войти</AlertTitle>
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              <DialogFooter className="flex-col gap-2 sm:flex-row">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleOpenChange(false)}
                  disabled={busy}
                >
                  Отмена
                </Button>
                <Button type="submit" disabled={busy || !token.trim()}>
                  {busy && <Loader2 className="animate-spin" aria-hidden />}
                  Войти и синхронизировать
                </Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
