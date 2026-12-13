/**
 * Every page on the site and the layout it sits in. The browser router (router.jsx) and the
 * build-time prerender (entry-server.jsx) both read this one table, so the HTML a visitor
 * gets first and the app that takes over from it are always the same pages.
 */
import { RootLayout } from '@/components/layout/RootLayout';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { AccountLayout } from '@/components/layout/AccountLayout';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { RequireAuth, RequireRole } from '@/components/auth/Guards';
import { MEMBER_ROLES, TEAM_ROLES } from '@/lib/dashboards';
import { RouteError } from '@/pages/misc/RouteError';
import { registerRoutes } from '@/lib/routeRegistry';
import { academyApi, careersApi, catalogueApi, contentApi, marketApi, qk } from '@/lib/endpoints';

// Warm the data for a detail page on hover, alongside its code.
const prefetchStyle = ({ params, queryClient }) =>
  queryClient.prefetchQuery({
    queryKey: qk.style(params.slug),
    queryFn: () => catalogueApi.style(params.slug),
    staleTime: 5 * 60_000,
  });
const prefetchConfigurator = ({ params, queryClient }) =>
  queryClient.prefetchQuery({
    queryKey: qk.style(params.styleSlug),
    queryFn: () => catalogueApi.style(params.styleSlug),
    staleTime: 5 * 60_000,
  });
const prefetchProgramme = ({ params, queryClient }) =>
  queryClient.prefetchQuery({
    queryKey: qk.programme(params.programmeSlug),
    queryFn: () => academyApi.programme(params.programmeSlug),
    staleTime: 60_000,
  });
const prefetchJob = ({ params, queryClient }) =>
  queryClient.prefetchQuery({
    queryKey: qk.job(params.jobSlug),
    queryFn: () => careersApi.job(params.jobSlug),
    staleTime: 60_000,
  });
const prefetchPost = ({ params, queryClient }) =>
  queryClient.prefetchQuery({
    queryKey: qk.post(params.slug),
    queryFn: () => contentApi.post(params.slug),
    staleTime: 5 * 60_000,
  });
const prefetchProduct = ({ params, queryClient }) =>
  queryClient.prefetchQuery({
    queryKey: qk.marketProduct(params.slug),
    queryFn: () => marketApi.product(params.slug),
    staleTime: 5 * 60_000,
  });
const prefetchFabric = ({ params, queryClient }) =>
  queryClient.prefetchQuery({
    queryKey: qk.fabric(params.slug),
    queryFn: () => catalogueApi.fabric(params.slug),
    staleTime: 5 * 60_000,
  });

/** Code-split page: the chunk downloads on first visit (or on hover via PrefetchLink). */
const page = (load, handle) => ({
  lazy: async () => ({ Component: (await load()).default }),
  ...(handle ? { handle } : {}),
});

export const routes = [
  {
    element: <RootLayout />,
    errorElement: <RouteError />,
    children: [
      {
        element: <PublicLayout />,
        children: [
          { index: true, ...page(() => import('@/pages/home/HomePage'), { overlayHeader: true }) },

          // Auth
          { path: 'login', ...page(() => import('@/pages/auth/LoginPage'), { hideFooter: true }) },
          {
            path: 'register',
            ...page(() => import('@/pages/auth/RegisterPage'), { hideFooter: true }),
          },
          {
            path: 'forgot-password',
            ...page(() => import('@/pages/auth/ForgotPasswordPage'), { hideFooter: true }),
          },
          {
            path: 'reset-password/:token',
            ...page(() => import('@/pages/auth/ResetPasswordPage'), { hideFooter: true }),
          },
          {
            path: 'verify-email/:token',
            ...page(() => import('@/pages/auth/VerifyEmailPage'), { hideFooter: true }),
          },

          // Design system reference
          { path: 'styleguide', ...page(() => import('@/pages/dev/StyleguidePage')) },

          // Bespoke & shop (Phase 2–3)
          { path: 'collections', ...page(() => import('@/pages/catalogue/CataloguePage')) },
          { path: 'collections/:slug', ...page(() => import('@/pages/catalogue/CataloguePage')) },
          {
            path: 'styles/:slug',
            ...page(() => import('@/pages/catalogue/StylePage'), { prefetch: prefetchStyle }),
          },
          { path: 'fabrics', ...page(() => import('@/pages/catalogue/FabricsPage')) },
          {
            path: 'fabrics/:slug',
            ...page(() => import('@/pages/catalogue/FabricPage'), { prefetch: prefetchFabric }),
          },
          {
            // "Your own style": send us a design to be sewn in this fabric.
            path: 'fabrics/:slug/your-style',
            element: <RequireAuth />,
            children: [{ index: true, ...page(() => import('@/pages/catalogue/YourStylePage')) }],
          },
          { path: 'try-on', ...page(() => import('@/pages/tryon/TryOnPage')) },
          {
            path: 'customise/:styleSlug',
            ...page(() => import('@/pages/configurator/ConfiguratorPage'), {
              prefetch: prefetchConfigurator,
            }),
          },
          { path: 'book', ...page(() => import('@/pages/book/BookPage')) },

          // The Market: ready-to-wear, cloth by the yard, caps and accessories
          {
            path: 'market',
            ...page(() => import('@/pages/market/MarketPage'), { overlayHeader: true }),
          },
          { path: 'market/c/:categorySlug', ...page(() => import('@/pages/market/MarketPage')) },
          {
            path: 'market/:slug',
            ...page(() => import('@/pages/market/ProductPage'), { prefetch: prefetchProduct }),
          },
          { path: 'cart', ...page(() => import('@/pages/cart/CartPage')) },
          {
            path: 'checkout',
            ...page(() => import('@/pages/checkout/CheckoutPage'), { hideFooter: true }),
          },
          {
            path: 'checkout/complete',
            ...page(() => import('@/pages/checkout/CompletePage'), { hideFooter: true }),
          },

          // Academy (Phase 4)
          { path: 'academy', ...page(() => import('@/pages/academy/AcademyPage')) },
          {
            path: 'academy/enrolled',
            ...page(() => import('@/pages/academy/EnrolledPage'), { hideFooter: true }),
          },
          {
            path: 'academy/enrol/:cohortId',
            ...page(() => import('@/pages/academy/EnrolPage'), { hideFooter: true }),
          },
          {
            path: 'academy/:programmeSlug',
            ...page(() => import('@/pages/academy/ProgrammePage'), { prefetch: prefetchProgramme }),
          },
          { path: 'verify', ...page(() => import('@/pages/academy/VerifyPage')) },
          { path: 'verify/:certificateId', ...page(() => import('@/pages/academy/VerifyPage')) },
          {
            path: 'learn/:enrollmentId',
            element: <RequireAuth />,
            children: [{ index: true, ...page(() => import('@/pages/learn/WorkspacePage')) }],
          },

          // Careers (Phase 5)
          { path: 'careers', ...page(() => import('@/pages/careers/CareersPage')) },
          {
            path: 'careers/apprenticeship',
            ...page(() => import('@/pages/careers/ApprenticeshipPage')),
          },
          {
            path: 'careers/apply/:jobSlug',
            ...page(() => import('@/pages/careers/ApplyPage'), { hideFooter: true }),
          },
          {
            path: 'careers/:jobSlug',
            ...page(() => import('@/pages/careers/JobPage'), { prefetch: prefetchJob }),
          },

          // Content (Phase 6)
          { path: 'about', ...page(() => import('@/pages/content/AboutPage')) },
          { path: 'blog', ...page(() => import('@/pages/content/BlogPage')) },
          {
            path: 'blog/:slug',
            ...page(() => import('@/pages/content/PostPage'), { prefetch: prefetchPost }),
          },
          { path: 'contact', ...page(() => import('@/pages/content/ContactPage')) },
          { path: 'faq', ...page(() => import('@/pages/content/FaqPage')) },
          { path: 'privacy', ...page(() => import('@/pages/content/PrivacyPage')) },
          { path: 'terms', ...page(() => import('@/pages/content/TermsPage')) },

          { path: '*', ...page(() => import('@/pages/misc/NotFoundPage')) },
        ],
      },
      {
        path: 'account',
        element: <PublicLayout />,
        children: [
          {
            element: (
              <RequireAuth>
                <AccountLayout />
              </RequireAuth>
            ),
            children: [
              // Everyone signed in can change their own password and details.
              { path: 'settings', ...page(() => import('@/pages/account/SettingsPage')) },
              {
                // The customer's dashboard. Team-only accounts are taken to the admin console instead.
                element: <RequireRole roles={MEMBER_ROLES} />,
                children: [
                  { index: true, ...page(() => import('@/pages/account/OverviewPage')) },
                  { path: 'orders', ...page(() => import('@/pages/account/OrdersPage')) },
                  { path: 'orders/:id', ...page(() => import('@/pages/account/OrderPage')) },
                  {
                    path: 'measurements',
                    ...page(() => import('@/pages/account/MeasurementsPage')),
                  },
                  {
                    path: 'measurements/new',
                    ...page(() => import('@/pages/account/MeasurementEditPage')),
                  },
                  {
                    path: 'measurements/:id',
                    ...page(() => import('@/pages/account/MeasurementEditPage')),
                  },
                  {
                    path: 'saved-designs',
                    ...page(() => import('@/pages/account/SavedDesignsPage')),
                  },
                  { path: 'wishlist', ...page(() => import('@/pages/account/WishlistPage')) },
                  {
                    path: 'your-styles',
                    ...page(() => import('@/pages/account/YourStylesPage')),
                  },
                  {
                    path: 'appointments',
                    ...page(() => import('@/pages/account/AppointmentsPage')),
                  },
                  { path: 'try-ons', ...page(() => import('@/pages/account/TryOnsPage')) },
                ],
              },
              {
                // Academy students: their courses and certificates.
                element: <RequireRole roles={['student']} />,
                children: [
                  { path: 'learning', ...page(() => import('@/pages/account/LearningPage')) },
                  {
                    path: 'certificates',
                    ...page(() => import('@/pages/account/CertificatesPage')),
                  },
                ],
              },
              {
                // People who have applied for a job.
                element: <RequireRole roles={['applicant']} />,
                children: [
                  {
                    path: 'applications',
                    ...page(() => import('@/pages/account/ApplicationsPage')),
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        path: 'admin',
        element: (
          <RequireRole roles={TEAM_ROLES}>
            <AdminLayout />
          </RequireRole>
        ),
        children: [
          { index: true, ...page(() => import('@/pages/admin/DashboardPage')) },
          {
            path: 'users',
            element: <RequireRole roles={['admin']} />,
            children: [{ index: true, ...page(() => import('@/pages/admin/UsersPage')) }],
          },
          {
            element: <RequireRole roles={['admin', 'staff']} />,
            children: [
              { path: 'orders', ...page(() => import('@/pages/admin/orders/OrdersAdminPage')) },
              { path: 'orders/:id', ...page(() => import('@/pages/admin/orders/OrderAdminPage')) },
              {
                path: 'appointments',
                ...page(() => import('@/pages/admin/AppointmentsAdminPage')),
              },
              { path: 'customers', ...page(() => import('@/pages/admin/CustomersPage')) },
              {
                path: 'your-styles',
                ...page(() => import('@/pages/admin/YourStylesAdminPage')),
              },
              { path: 'reviews', ...page(() => import('@/pages/admin/ReviewsAdminPage')) },
            ],
          },
          {
            path: 'payments',
            element: <RequireRole roles={['admin']} />,
            children: [{ index: true, ...page(() => import('@/pages/admin/PaymentsPage')) }],
          },
          {
            element: <RequireRole roles={['admin', 'staff']} />,
            children: [
              { path: 'styles', ...page(() => import('@/pages/admin/catalogue/StylesPage')) },
              {
                path: 'fabrics',
                ...page(() => import('@/pages/admin/catalogue/FabricsAdminPage')),
              },
              {
                path: 'collections',
                ...page(() => import('@/pages/admin/catalogue/CollectionsAdminPage')),
              },
              {
                path: 'try-on-assets',
                ...page(() => import('@/pages/admin/catalogue/TryOnAssetsPage')),
              },
              { path: 'market', ...page(() => import('@/pages/admin/market/MarketAdminPage')) },
              { path: 'market/new', ...page(() => import('@/pages/admin/market/ProductEditPage')) },
              {
                path: 'market-categories',
                ...page(() => import('@/pages/admin/market/MarketCategoriesPage')),
              },
              { path: 'market/:id', ...page(() => import('@/pages/admin/market/ProductEditPage')) },
            ],
          },
          {
            // Programme content, enrolments and certificates: admins only.
            element: <RequireRole roles={['admin']} />,
            children: [
              {
                path: 'programmes',
                ...page(() => import('@/pages/admin/academy/ProgrammesAdminPage')),
              },
              {
                path: 'programmes/:id',
                ...page(() => import('@/pages/admin/academy/ProgrammeAdminPage')),
              },
              {
                path: 'enrolments',
                ...page(() => import('@/pages/admin/academy/EnrolmentsAdminPage')),
              },
              {
                path: 'certificates',
                ...page(() => import('@/pages/admin/academy/CertificatesAdminPage')),
              },
            ],
          },
          {
            // Tutors teach here: their cohorts, the register and grading.
            element: <RequireRole roles={['admin', 'tutor']} />,
            children: [
              { path: 'cohorts', ...page(() => import('@/pages/admin/academy/CohortsAdminPage')) },
              {
                path: 'cohorts/:id',
                ...page(() => import('@/pages/admin/academy/CohortAdminPage')),
              },
              { path: 'grading', ...page(() => import('@/pages/admin/academy/GradingPage')) },
            ],
          },
          {
            // Recruitment and the team: admins only.
            element: <RequireRole roles={['admin']} />,
            children: [
              { path: 'applicants', ...page(() => import('@/pages/admin/careers/PipelinePage')) },
              { path: 'jobs', ...page(() => import('@/pages/admin/careers/JobsAdminPage')) },
              { path: 'staff', ...page(() => import('@/pages/admin/careers/StaffAdminPage')) },
            ],
          },
          {
            // What the site says, and how the business runs: admins only.
            element: <RequireRole roles={['admin']} />,
            children: [
              { path: 'content', ...page(() => import('@/pages/admin/site/ContentAdminPage')) },
              { path: 'settings', ...page(() => import('@/pages/admin/site/SettingsAdminPage')) },
            ],
          },
        ],
      },
    ],
  },
];

registerRoutes(routes);
