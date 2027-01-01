import {accountPurchasesPath, purchaseActionBase, purchaseApiBase} from './account-purchases-paths';
import {Alert} from '@shadcn/alert/alert';
import {Button, LinkButton} from '@shadcn/button/button';
import {Spinner} from '@shadcn/spinner/spinner';
import {Empty} from '@shadcn/empty/empty';
import {Trans} from '@ui/i18n/trans';
import {message} from '@ui/i18n/message';
import {useSettings} from '@ui/settings/use-settings';
import {toast} from '@ui/toast/toast';
import {
  GraduationCapIcon,
  HeadphonesIcon,
  PackageOpenIcon,
  ShieldCheckIcon,
} from 'lucide-react';
import {auth} from '@common/auth/use-auth';
import {apiClient} from '@common/http/query-client';
import {
  getApiErrorMessage,
  parseApiError,
} from '@common/http/errors/parsed-api-error';
import {useCallback, useEffect, useState} from 'react';
import {Link, Navigate, useLocation, useSearchParams} from 'react-router';
import {
  DEMO_AUDIO_ORDERS,
  DEMO_DOWNLOAD_ORDERS,
  DEMO_PORTAL_COURSES,
} from './my-portal-demo-data';
import {PortalEntitlementPack} from './portal-entitlement-packs';
import {PortalOrdersTable} from './portal-orders-table';
import {PortalSettingsPanel} from './portal-settings-panel';
import {
  filterCourses,
  PortalCourseFilters,
  PortalCourseGrid,
  type CourseFilter,
  type PortalCourse,
} from './my-portal-library-ui';
import {MyPortalShell} from './my-portal-shell';
import {PortalSidebar} from './my-portal-sidebar';
import {PortalLibraryLayout} from './portal-library-layout';
import {PortalOverview} from './portal-overview';
import {parsePortalSection, type PortalSection} from './portal-section';
import {PortalSectionLayout} from './portal-section-layout';
import {PortalReviewDialog} from './portal-review-dialog';
import {MyPortalFollowing} from './my-portal-following';
import {RecoveryRequest} from './portal-recovery';
import {
  PORTAL_EMAIL_KEY,
  type PortalOrder,
  type PortalOrderDownload,
} from './portal-order-types';

type EnrolledCourse = PortalCourse;

function purchaseAccessProblem(reason: unknown) {
  const {status} = parseApiError(reason);
  return status === 401 || status === 403 ? 'verification' : 'unavailable';
}

export function MyPortalLibrary({mode, account = false}: {mode: 'auth' | 'guest'; account?: boolean}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeSection = parsePortalSection(searchParams.get('section'));
  const setActiveSection = (section: PortalSection) => {
    const next = new URLSearchParams(searchParams);
    if (section === 'overview') {
      next.delete('section');
    } else {
      next.set('section', section);
    }
    setSearchParams(next, {replace: true});
    window.scrollTo({top: 0, behavior: 'smooth'});
  };
  const [filter, setFilter] = useState<CourseFilter>('all');
  const [courses, setCourses] = useState<EnrolledCourse[]>([]);
  const [orders, setOrders] = useState<PortalOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [courseFailed, setCourseFailed] = useState(false);
  const [purchasesProblem, setPurchasesProblem] = useState<
    ReturnType<typeof purchaseAccessProblem>
  >();
  const [busy, setBusy] = useState<string>();
  const [reviewOrderId, setReviewOrderId] = useState<string>();
  const reviewsEnabled = useSettings()?.storefront?.reviews_enabled !== false;
  const portalEmail = mode === 'auth' ? undefined : (() => {
    try {
      return sessionStorage.getItem(PORTAL_EMAIL_KEY) ?? undefined;
    } catch {
      return undefined;
    }
  })();
  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setCourseFailed(false);
    setPurchasesProblem(undefined);
    try {
      if (mode === 'auth') {
        const {data} = await apiClient.get(purchaseApiBase(true) + '/library', {signal});
        if (signal?.aborted) return;
        setCourses(data.courses ?? []);
        setOrders(data.orders ?? []);
      } else {
        const {data: payload} = await apiClient.get('/api/v1/public/my-portal/library', {signal});
        if (signal?.aborted) return;
        setCourses(payload?.courses ?? payload?.data?.courses ?? []);
        setOrders(payload?.orders ?? payload?.data?.orders ?? []);
      }
    } catch (reason) {
      if (signal?.aborted) return;
      setOrders([]);
      setCourses([]);
      setPurchasesProblem(purchaseAccessProblem(reason));
      setCourseFailed(mode === 'auth');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [mode]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const withCsrf = async (): Promise<Record<string, string>> => {
    await fetch('/sanctum/csrf-cookie', {credentials: 'same-origin'});
    const token = document.cookie
      .split('; ')
      .find(value => value.startsWith('XSRF-TOKEN='))
      ?.split('=')[1];
    const headers: Record<string, string> = {Accept: 'application/json'};
    if (token) headers['X-XSRF-TOKEN'] = decodeURIComponent(token);
    return headers;
  };

  const download = async (order: PortalOrder, entitlement: PortalOrderDownload) => {
    if (order.is_demo) {
      toast(message('Sample download — real files appear after purchase.'));
      return;
    }
    setBusy(`download-${entitlement.id}`);
    try {
      const headers = await withCsrf();
      const response = await apiClient.post(
        `${purchaseActionBase(mode === 'auth')}/${order.id}/downloads/${entitlement.id}`,
        {},
        {headers},
      );
      const payload = response.data;
      if (!payload?.url)
        throw new Error(
          payload?.message || 'This protected download is no longer available.',
        );
      window.location.assign(payload.url);
    } catch (reason) {
      const apiMessage = getApiErrorMessage(reason);
      toast.danger(
        apiMessage !== 'An error occurred.'
          ? apiMessage
          : reason instanceof Error
            ? reason.message
            : 'Unable to prepare your download.',
      );
    } finally {
      setBusy(undefined);
    }
  };

  const resend = async (order: PortalOrder) => {
    if (order.is_demo) {
      toast(message('Sample receipt — real receipts appear after purchase.'));
      return;
    }
    setBusy(`receipt-${order.id}`);
    try {
      const headers = await withCsrf();
      const response = await apiClient.post(
        `${purchaseActionBase(mode === 'auth')}/${order.id}/resend-receipt`,
        {},
        {headers},
      );
      const payload = response.data;
      if (!payload && response.status >= 400)
        throw new Error('Unable to resend the receipt.');
      toast(message('Your receipt is being sent.'));
      void load();
    } catch (reason) {
      const apiMessage = getApiErrorMessage(reason);
      toast.danger(
        apiMessage !== 'An error occurred.'
          ? apiMessage
          : reason instanceof Error
            ? reason.message
            : 'Unable to resend the receipt.',
      );
    } finally {
      setBusy(undefined);
    }
  };

  const realDownloadOrders = orders.filter(
    order =>
      (!order.status || order.status === 'completed') &&
      order.product_type !== 'course' &&
      order.product_type !== 'audio' &&
      order.product_type !== 'telegram_access' &&
      !order.course_id,
  );
  const realAudioOrders = orders.filter(
    order => (!order.status || order.status === 'completed') && order.product_type === 'audio',
  );
  // Full empty library → sample layout; any real purchase replaces demos.
  const usingDemoLibrary =
    mode === 'guest' && !loading &&
    !courses.length &&
    !orders.length &&
    !courseFailed &&
    !purchasesProblem;
  const displayCourses = usingDemoLibrary ? DEMO_PORTAL_COURSES : courses;
  const filteredCourses = filterCourses(displayCourses, filter);
  const downloadOrders = usingDemoLibrary
    ? (DEMO_DOWNLOAD_ORDERS as PortalOrder[])
    : realDownloadOrders;
  const audioOrders = usingDemoLibrary
    ? (DEMO_AUDIO_ORDERS as PortalOrder[])
    : realAudioOrders;
  const reviewingOrder = orders.find(order => order.id === reviewOrderId);
  const authQuery = portalEmail
    ? `?email=${encodeURIComponent(portalEmail)}`
    : '';

  const sectionTitle =
    activeSection === 'overview' ? (
      account ? <Trans message="Purchases" /> : <Trans message="My Portal" />
    ) : activeSection === 'courses' ? (
      <Trans message="My courses" />
    ) : activeSection === 'downloads' ? (
      <Trans message="Downloads" />
    ) : activeSection === 'audio' ? (
      <Trans message="Audio library" />
    ) : activeSection === 'orders' ? (
      <Trans message="Orders" />
    ) : activeSection === 'following' ? (
      <Trans message="Following" />
    ) : (
      <Trans message="Account settings" />
    );

  if (mode === 'guest' && purchasesProblem === 'verification') {
    return <RecoveryRequest onVerified={load} />;
  }

  // Unknown ?section= redirects to the portal home instead of silently
  // rendering Overview (D10). Placed after the hooks above so hook order
  // stays stable; the library load may fire once before the redirect.
  if (activeSection === null) {
    return <Navigate to={account ? accountPurchasesPath : "/myportal"} replace />;
  }

  if (loading) {
    return (
      <PortalLibraryLayout
        account={account}
        nav={{
          mode,
          email: portalEmail || auth.user?.email || undefined,
          activeSection,
          onSectionChange: setActiveSection,
        }}
      >
        {!account && <PortalSidebar
          mode={mode}
          email={portalEmail || auth.user?.email || undefined}
          activeSection={activeSection}
          onSectionChange={setActiveSection}
        />}
        <PortalSectionLayout title={sectionTitle}>
          <div className="flex min-h-40 items-center justify-center">
            <Spinner />
          </div>
        </PortalSectionLayout>
      </PortalLibraryLayout>
    );
  }

  if (mode === 'guest' && purchasesProblem === 'unavailable') {
    return (
      <MyPortalShell>
        <PurchaseAccessAlert problem={purchasesProblem} retry={load} />
      </MyPortalShell>
    );
  }

  return (
    <PortalLibraryLayout
      account={account}
      nav={{
        mode,
        email: portalEmail || auth.user?.email || undefined,
        activeSection,
        onSectionChange: setActiveSection,
      }}
    >
      {!account && <PortalSidebar
        mode={mode}
        email={portalEmail || auth.user?.email || undefined}
        activeSection={activeSection}
        onSectionChange={setActiveSection}
      />}
      <PortalSectionLayout title={sectionTitle}>
        <div className="flex flex-col gap-6">
          {purchasesProblem && activeSection !== 'settings' ? (
            <PurchaseAccessAlert
              problem={purchasesProblem}
              retry={load}
              hasCourses={activeSection === 'courses' && courses.length > 0}
            />
          ) : null}
          {usingDemoLibrary && (activeSection === 'courses' || activeSection === 'downloads' || activeSection === 'audio') ? (
            <Alert fillStyle="subtleFill">
              <PackageOpenIcon />
              <Alert.Title>
                <Trans message="Sample library layout" />
              </Alert.Title>
              <Alert.Description>
                <Trans message="Showing demo courses and downloads so you can preview the portal. Your real purchases replace this automatically." />
              </Alert.Description>
            </Alert>
          ) : null}

          {account && !purchasesProblem && activeSection === 'overview' && (
            <Link to="/myportal?recovery=1" className="text-sm text-primary underline"><Trans message="Recover purchases made with another email" /></Link>
          )}
          {activeSection === 'overview' ? (
            <PortalOverview
              firstName={
                auth.user?.name?.split(' ')[0] ||
                portalEmail?.split('@')[0] ||
                'there'
              }
              courses={usingDemoLibrary ? [] : displayCourses}
              orders={usingDemoLibrary ? [] : orders}
              purchasesProblem={purchasesProblem}
              courseFailed={courseFailed}
              onNavigate={setActiveSection}
            />
          ) : null}

          {activeSection === 'courses' ? (
            <section className="flex flex-col gap-4">
              <PortalCourseFilters value={filter} onChange={setFilter}>
              {courseFailed && !courses.length ? (
                <Alert variant="warning" fillStyle="subtleFill">
                  <GraduationCapIcon />
                  <Alert.Title>
                    <Trans message="Courses unavailable" />
                  </Alert.Title>
                  <Alert.Description>
                    <Trans message="Unable to load your courses." />
                    <Button className="mt-3" size="sm" variant="outline" onClick={() => void load()}>
                      <Trans message="Try again" />
                    </Button>
                  </Alert.Description>
                </Alert>
              ) : filteredCourses.length ? (
                <PortalCourseGrid courses={filteredCourses} />
              ) : purchasesProblem && !courses.length ? null : (
                <Empty.Root className="border border-border px-4 py-8">
                  <Empty.Header>
                    <Empty.Media variant="icon"><GraduationCapIcon /></Empty.Media>
                    <Empty.Title>
                      {displayCourses.length ? <Trans message="No courses in this filter" /> : <Trans message="No courses yet" />}
                    </Empty.Title>
                    <Empty.Description>
                      {displayCourses.length ? <Trans message="Try another filter to see more of your courses." /> : <Trans message="Your enrolled courses will show up here." />}
                    </Empty.Description>
                  </Empty.Header>
                  {displayCourses.length && filter !== 'all' ? (
                    <Empty.Content>
                      <Button variant="outline" onClick={() => setFilter('all')}><Trans message="View all courses" /></Button>
                    </Empty.Content>
                  ) : null}
                </Empty.Root>
              )}
              </PortalCourseFilters>
              {mode === 'guest' && courses.length ? (
                <p className="text-xs text-muted-foreground">
                  <Trans message="Optional: create an account with this email to keep progress on all devices." />{' '}
                  <Link className="underline" to={`/register${authQuery}`}>
                    <Trans message="Create account" />
                  </Link>
                </p>
              ) : null}
            </section>
          ) : null}

          {activeSection === 'downloads' && !purchasesProblem ? (
            <section className="flex flex-col gap-4">
              {downloadOrders.length ? (
                <div className="flex flex-col gap-4">
                  {downloadOrders.map(order => (
                    <PortalEntitlementPack
                      key={order.id}
                      order={order}
                      busy={busy}
                      variant="files"
                      onDownload={download as any}
                    />
                  ))}
                </div>
              ) : (
                <Empty.Root className="border border-border px-4 py-8">
                  <Empty.Header>
                    <Empty.Media variant="icon"><PackageOpenIcon /></Empty.Media>
                    <Empty.Title><Trans message="No downloads yet" /></Empty.Title>
                    <Empty.Description><Trans message="File downloads from your purchases will show up here." /></Empty.Description>
                  </Empty.Header>
                </Empty.Root>
              )}
            </section>
          ) : null}

          {activeSection === 'audio' && !purchasesProblem ? (
            <section className="flex flex-col gap-4">
              {audioOrders.length ? (
                <div className="flex flex-col gap-4">
                  {audioOrders.map(order => (
                    <PortalEntitlementPack
                      key={order.id}
                      order={order}
                      busy={busy}
                      variant="audio"
                      onDownload={download as any}
                    />
                  ))}
                </div>
              ) : (
                <Empty.Root className="border border-border px-4 py-8">
                  <Empty.Header>
                    <Empty.Media variant="icon">
                      <HeadphonesIcon />
                    </Empty.Media>
                    <Empty.Title>
                      <Trans message="No audio packs yet" />
                    </Empty.Title>
                    <Empty.Description>
                      <Trans message="Purchased audio packs will show up here with downloads." />
                    </Empty.Description>
                  </Empty.Header>
                </Empty.Root>
              )}
            </section>
          ) : null}

          {activeSection === 'orders' && !purchasesProblem ? (
            <section className="flex flex-col gap-4">
              <PortalOrdersTable
                orders={orders}
                allowTelegramAccess={account && mode === 'auth'}
                busy={busy}
                onResend={resend as any}
                onReview={
                  reviewsEnabled ? order => setReviewOrderId(order.id) : undefined
                }
              />
            </section>
          ) : null}

          {activeSection === 'following' ? (
            <MyPortalFollowing mode={mode} />
          ) : null}

          {activeSection === 'settings' ? (
            <PortalSettingsPanel
              mode={mode}
              name={auth.user?.name || undefined}
              email={portalEmail || auth.user?.email || undefined}
              registerHref={`/register${authQuery}`}
            />
          ) : null}

          {reviewsEnabled && reviewingOrder && !reviewingOrder.is_demo ? (
            <PortalReviewDialog
              key={reviewingOrder.id}
              order={reviewingOrder}
              account={account}
              onClose={() => setReviewOrderId(undefined)}
              onSaved={review =>
                setOrders(current =>
                  current.map(order =>
                    order.id === reviewingOrder.id ? {...order, review} : order,
                  ),
                )
              }
            />
          ) : null}
        </div>
      </PortalSectionLayout>
    </PortalLibraryLayout>
  );
}

function PurchaseAccessAlert({
  problem,
  retry,
  hasCourses = false,
}: {
  problem: ReturnType<typeof purchaseAccessProblem>;
  retry: () => Promise<void>;
  hasCourses?: boolean;
}) {
  const {pathname, search, hash} = useLocation();
  const requiresVerification = problem === 'verification';
  const account = pathname.startsWith(accountPurchasesPath);

  return (
    <Alert
      variant={hasCourses && requiresVerification ? 'default' : 'warning'}
      fillStyle="subtleFill"
    >
      <ShieldCheckIcon />
      <Alert.Title>
        {requiresVerification ? (
          <Trans message={account ? "Verify your account email" : "Verify your purchase email"} />
        ) : (
          <Trans message="Purchases unavailable" />
        )}
      </Alert.Title>
      <Alert.Description>
        {requiresVerification ? (
          <>
            <p>
              {account ? (
                <Trans message="Verify your account email to access your purchases." />
              ) : hasCourses ? (
                <Trans message="Your listed courses are available. Verify the email you used at checkout to find additional purchases." />
              ) : (
                <Trans message="Verify the email you used at checkout to see your purchases in this browser." />
              )}
            </p>
            <LinkButton
              className="mt-3"
              size="sm"
              variant="outline"
              to={account ? '/verify-email' : {pathname, search, hash}}
              state={account ? undefined : {forceRecovery: true}}
            >
              <Trans message={account ? "Verify account email" : "Verify purchase email"} />
            </LinkButton>
          </>
        ) : (
          <>
            <p>
              <Trans message="We could not load your purchases. Please try again." />
            </p>
            <Button className="mt-3" size="sm" variant="outline" onClick={() => void retry()}>
              <Trans message="Try again" />
            </Button>
          </>
        )}
      </Alert.Description>
    </Alert>
  );
}

