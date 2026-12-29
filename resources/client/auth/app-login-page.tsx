import {readPurchaseReturn} from '@app/digital-products/public/account-purchases-paths';
import {Link} from 'react-router';
import {GuestRoute} from '@common/auth/guards/guest-route';
import {TwoFactorChallengePage} from '@common/auth/ui/account-settings/two-factor/two-factor-challenge-page';
import {LoginPage} from '@common/auth/ui/login-page';
import {Button} from '@shadcn/button/button';
import {Trans} from '@ui/i18n/trans';
import {useSettings} from '@ui/settings/use-settings';
import {useState} from 'react';

export function Component() {
  const {base_url, site} = useSettings();
  const [isTwoFactor, setIsTwoFactor] = useState(false);

  const component = isTwoFactor ? (
    <TwoFactorChallengePage />
  ) : (
    <LoginPage onTwoFactorChallenge={() => setIsTwoFactor(true)}>
      {readPurchaseReturn() && (
        <Link to="/myportal?recovery=1" className="text-sm text-primary underline">
          <Trans message="Recover purchases made with another email" />
        </Link>
      )}
      {site?.demo ? (
        <div className="fixed top-0 left-0 m-4 flex w-110 max-w-full flex-col gap-0.5 rounded-card border bg-card p-4 shadow-md">
          <div className="font-medium">
            <Trans message="Demo mode" />
          </div>
          <div className="text-sm text-muted-foreground">
            Use demo one-click login buttons to login with a premade account or
            create a new account and login manually.
          </div>
          <form action={`${base_url}/demo-login`} method="POST">
            <div className="mt-3 flex gap-2">
              <Button
                color="primary"
                variant="outline"
                size="sm"
                type="submit"
                name="type"
                value="admin"
              >
                Login as admin
              </Button>
              <Button
                color="primary"
                variant="outline"
                size="sm"
                type="submit"
                name="type"
                value="user"
              >
                Login as user
              </Button>
            </div>
          </form>
        </div>
      ) : null}
    </LoginPage>
  );

  return <GuestRoute>{component}</GuestRoute>;
}
