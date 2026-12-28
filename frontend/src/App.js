import './App.css';
import {RouterProvider, createBrowserRouter, Navigate, useLocation} from 'react-router-dom'
import ProtectedRoute from './utils/ProtectedRoute';
import VendorRoute from './utils/VendorRoute';
import AdminRoute from './utils/AdminRoute';
import {ToastContainer} from 'react-toastify';
import { useSelector } from 'react-redux';
import { fetchSidebar } from './redux/reducer/sidebardata';
import { Suspense, lazy, useEffect } from 'react';
import { useDispatch } from 'react-redux';
import 'react-toastify/dist/ReactToastify.css';
import './style/style.css';

// Storefront imports
import { ThemeProvider } from '@mui/material/styles';
import { getStorefrontTheme } from './storefront/theme';
import StorefrontLayout from './storefront/layout/StorefrontLayout';
import { PRIVACY, SHIPPING, TERMS, CONTACT, DISCLOSURE } from './storefront/pages/legal/content';
import { useMemo, useState } from 'react';
import CircularProgress from '@mui/material/CircularProgress';
import AppSplash from './storefront/components/AppSplash';
import InstallPrompt from './storefront/components/InstallPrompt';
import Box from '@mui/material/Box';
import { trackPageview } from './utils/analytics';
import { Analytics } from '@vercel/analytics/react';
import { SpeedInsights } from '@vercel/speed-insights/react';

// Vendor (Restaurant-role) dashboard imports

// Food delivery app (separate themed experience mounted at /food)

// ── Code-split routes ────────────────────────────────────────────────
// Every page below loads as its own chunk. Before this, App.js imported all
// of them statically, so a customer opening the storefront homepage also
// downloaded the admin panel, the vendor panel, the rider dashboard, the MUI
// data grid, the charting library and the map before first paint.
// Declared after the imports because `import/first` is an error in this
// build, not a warning.
const FoodApp = lazy(() => import('./food/FoodApp'));
const Layout = lazy(() => import('./layout/layout'));
const VendorLayout = lazy(() => import('./vendor/VendorLayout'));
const Auth = lazy(() => import('./pages/Auth'));
const DynamicForm = lazy(() => import('./pages/DynamicForm'));
const ManageCategories = lazy(() => import('./pages/category/ManageCategories'));
const ManageProducts = lazy(() => import('./pages/products/ManageProducts'));
const ImportProducts = lazy(() => import('./pages/products/ImportProducts'));
const Error404Page = lazy(() => import('./pages/Error404Page'));
const ManageWarhouse = lazy(() => import('./pages/warehouse/ManageWarehouse'));
const ManageUsers = lazy(() => import('./pages/users/ManageUsers'));
const ManageModuleUrls = lazy(() => import('./pages/module/ManageModuleUrls'));
const CreatePurchaseOrder = lazy(() => import('./pages/purchaseorder/CreatePurchaseOrder'));
const ManagePurchaseOrder = lazy(() => import('./pages/purchaseorder/ManagePurchaseOrder'));
const ManageSalesOrder = lazy(() => import('./pages/salesorder/ManageSalesOrder'));
const ManageRestaurants = lazy(() => import('./pages/food/ManageRestaurants'));
const ManageZones = lazy(() => import('./pages/food/ManageZones'));
const FoodDashboard = lazy(() => import('./pages/food/FoodDashboard'));
const ManageFoodOrders = lazy(() => import('./pages/food/ManageFoodOrders'));
const FoodMenuManager = lazy(() => import('./pages/food/FoodMenuManager'));
const RestaurantDetailAdmin = lazy(() => import('./pages/food/RestaurantDetailAdmin'));
const ManageCustomers = lazy(() => import('./pages/customers/ManageCustomers'));
const ManageCoupons = lazy(() => import('./pages/food/ManageCoupons'));
const ManageRiders = lazy(() => import('./pages/food/ManageRiders'));
const FoodPayments = lazy(() => import('./pages/food/FoodPayments'));
const PartnerApplications = lazy(() => import('./pages/food/PartnerApplications'));
const RiderCash = lazy(() => import('./pages/food/RiderCash'));
const ChatInbox = lazy(() => import('./pages/chat/ChatInbox'));
const ManageBanners = lazy(() => import('./pages/banners/ManageBanners'));
const ManageAnalytics = lazy(() => import('./pages/analytics/ManageAnalytics'));
const ManageAffiliateProducts = lazy(() => import('./pages/affiliate/ManageAffiliateProducts'));
const ManageAmazonPicks = lazy(() => import('./pages/amazon/ManageAmazonPicks'));
const ManagePrintRequests = lazy(() => import('./pages/printing/ManagePrintRequests'));
const PrintSetup = lazy(() => import('./pages/printing/PrintSetup'));
const ManagePressOrders = lazy(() => import('./pages/printing/ManagePressOrders'));
const PressCatalogSetup = lazy(() => import('./pages/printing/PressCatalogSetup'));
const ManageCorporate = lazy(() => import('./pages/printing/ManageCorporate'));
const ManageShowcase = lazy(() => import('./pages/printing/ManageShowcase'));
// ── Modular admin: per-business overview dashboards + index redirect ──
const ModuleControlCenter = lazy(() => import('./admin/pages/ModuleControlCenter'));
const AdminIndex = lazy(() => import('./admin/modules/AdminIndex'));
const RiderDashboard = lazy(() => import('./rider/RiderDashboard'));
const RiderLogin = lazy(() => import('./rider/RiderLogin'));
const HomePage = lazy(() => import('./storefront/pages/HomePage'));
const ProductCatalog = lazy(() => import('./storefront/pages/ProductCatalog'));
const ProductDetail = lazy(() => import('./storefront/pages/ProductDetail'));
const CartPage = lazy(() => import('./storefront/pages/CartPage'));
const CheckoutPage = lazy(() => import('./storefront/pages/CheckoutPage'));
const CustomerAuth = lazy(() => import('./storefront/pages/CustomerAuth'));
const CustomerAccount = lazy(() => import('./storefront/pages/CustomerAccount'));
const CustomPrintingPage = lazy(() => import('./storefront/pages/CustomPrintingPage'));
const AboutPage = lazy(() => import('./storefront/pages/AboutPage'));
const PrintRequestDetail = lazy(() => import('./storefront/pages/PrintRequestDetail'));
const DealsPage = lazy(() => import('./storefront/pages/DealsPage'));
const AmazonAssociatePage = lazy(() => import('./storefront/pages/AmazonAssociatePage'));
const AmazonPickDetail = lazy(() => import('./storefront/pages/AmazonPickDetail'));
const LegalPage = lazy(() => import('./storefront/pages/legal/LegalPage'));
const VendorRestaurant = lazy(() => import('./vendor/VendorRestaurant'));
const VendorMenu = lazy(() => import('./vendor/VendorMenu'));
const VendorOrders = lazy(() => import('./vendor/VendorOrders'));
const FoodHome = lazy(() => import('./food/pages/FoodHome'));
const RestaurantDetail = lazy(() => import('./food/pages/RestaurantDetail'));
const FoodCartPage = lazy(() => import('./food/pages/FoodCartPage'));
const BrowseRestaurants = lazy(() => import('./food/pages/BrowseRestaurants'));
const FoodCheckout = lazy(() => import('./food/pages/FoodCheckout'));
const FoodOrderTrack = lazy(() => import('./food/pages/FoodOrderTrack'));
const FoodMyOrders = lazy(() => import('./food/pages/FoodMyOrders'));
const BecomePartner = lazy(() => import('./food/pages/BecomePartner'));
// ── NobleSeek news desk (Trends-driven, max-ad detail pages) ──
const NobleSeekLayout = lazy(() => import('./nobleseek/layout/NobleSeekLayout'));
const NobleSeekListPage = lazy(() => import('./nobleseek/pages/NobleSeekListPage'));
const NobleSeekDetailPage = lazy(() => import('./nobleseek/pages/NobleSeekDetailPage'));
const NobleSeekInfoPage = lazy(() => import('./nobleseek/pages/NobleSeekInfoPage'));
const ManageNobleSeek = lazy(() => import('./pages/nobleseek/ManageNobleSeek'));
const BlogIndex = lazy(() => import('./storefront/pages/BlogPages').then(module => ({ default: module.BlogIndex })));
const BlogArticle = lazy(() => import('./storefront/pages/BlogPages').then(module => ({ default: module.BlogArticle })));

// Wraps the storefront with a dark-mode-aware theme.
// Lives inside the router so it re-renders cleanly on toggle.
function StorefrontWrapper() {
  const [darkMode, setDarkMode] = useState(
    () => localStorage.getItem('sf_dark') === 'true'
  );
  const theme = useMemo(
    () => getStorefrontTheme(darkMode ? 'dark' : 'light'),
    [darkMode]
  );
  const toggleDarkMode = () =>
    setDarkMode(d => {
      localStorage.setItem('sf_dark', String(!d));
      return !d;
    });

  return (
    <ThemeProvider theme={theme}>
      <StorefrontLayout toggleDarkMode={toggleDarkMode} darkMode={darkMode} />
    </ThemeProvider>
  );
}

// Food delivery app shell: its own dark theme + location provider + layout,
// mounted OUTSIDE the storefront wrapper so selecting "Food" switches the whole UI.
function StorefrontAuthTheme({ children }) {
  const theme = useMemo(
    () => getStorefrontTheme(localStorage.getItem('sf_dark') === 'true' ? 'dark' : 'light'),
    []
  );
  return <ThemeProvider theme={theme}>{children}</ThemeProvider>;
}

// See the legacy-redirect routes above: re-homes unprefixed admin URLs.
function AdminPrefixRedirect() {
  const loc = useLocation();
  return <Navigate to={`/admin${loc.pathname}${loc.search}`} replace />;
}

// Shown while a route's JS chunk downloads. Every page below is code-split
// (see the `lazy(...)` declarations above): before this, a customer opening
// the storefront homepage also downloaded the admin panel, the vendor panel,
// the rider dashboard, the data grid, the charting library and the map -- all
// of it parsed before first paint.
function RouteFallback() {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
      <CircularProgress />
    </Box>
  );
}

function App() {
  // `items` was dropped here when Layout started subscribing to the store
  // itself — App no longer renders the menu, it only triggers the fetch.
  const {status,error}=useSelector(state=>state.sidebardata);
  const {isLoggedIn}=useSelector(state=>state.isLoggedInReducer);
  const dispatch=useDispatch();

  useEffect(()=>{
    if(status=='idle'){
      dispatch(fetchSidebar());
    }
  },[status,dispatch])

  useEffect(()=>{
    if(isLoggedIn){
      dispatch(fetchSidebar());
    }
  },[isLoggedIn])

  const router=useMemo(()=>createBrowserRouter(
    [
      // ── Storefront Routes ──
      {
        path:"/",
        element:<StorefrontWrapper/>,
        children:[
          {index:true,element:<HomePage/>},
          {path:"shop",element:<ProductCatalog/>},
          {path:"blog",element:<BlogIndex/>},
          {path:"blog/:slug",element:<BlogArticle/>},
          {path:"blog/topic/:topic",element:<BlogIndex/>},
          {path:"product/:slug",element:<ProductDetail/>},
          {path:"cart",element:<CartPage/>},
          {path:"checkout",element:<CheckoutPage/>},
          {path:"account",element:<ProtectedRoute element={<CustomerAccount/>}/>},
          {path:"account/orders",element:<ProtectedRoute element={<CustomerAccount/>}/>},
          {path:"custom-printing",element:<CustomPrintingPage/>},
          {path:"deals",element:<DealsPage/>},
          {path:"amazon",element:<AmazonAssociatePage/>},
          {path:"amazon/:slug",element:<AmazonPickDetail/>},
          // Public, login-free URLs — both app stores require a reachable
          // privacy policy link, and it must not sit behind auth.
          {path:"contact",element:<LegalPage doc={CONTACT}/>},
          {path:"disclosure",element:<LegalPage doc={DISCLOSURE}/>},
          {path:"privacy",element:<LegalPage doc={PRIVACY}/>},
          {path:"terms",element:<LegalPage doc={TERMS}/>},
          {path:"shipping",element:<LegalPage doc={SHIPPING}/>},
          // Who runs the store — public for shoppers AND AdSense reviewers.
          {path:"about",element:<AboutPage/>},
          // Not ProtectedRoute: an anonymous visitor can still land here (e.g. a
          // shared link) and the page itself prompts login for the parts that need it.
          {path:"custom-printing/requests/:id",element:<ProtectedRoute element={<PrintRequestDetail/>}/>},
        ]
      },
      // ── NobleSeek news desk (lightweight, dedicated footer, max ads) ──
      // Outside StorefrontLayout on purpose: no cart/Redux/MegaMenu/chat bloat,
      // so FB-clicked readers get fast first paint. Theme via StorefrontAuthTheme.
      {
        path:"/nobleseek",
        element:<StorefrontAuthTheme><NobleSeekLayout/></StorefrontAuthTheme>,
        children:[
          {index:true,element:<NobleSeekListPage/>},
          // Static trust pages BEFORE :slug — RRv6 ranks static higher, but
          // explicit order removes any doubt (and reads correctly).
          {path:"about",element:<NobleSeekInfoPage page="about"/>},
          {path:"contact",element:<NobleSeekInfoPage page="contact"/>},
          {path:"privacy",element:<NobleSeekInfoPage page="privacy"/>},
          {path:"disclaimer",element:<NobleSeekInfoPage page="disclaimer"/>},
          {path:"ethics",element:<NobleSeekInfoPage page="ethics"/>},
          {path:":slug",element:<NobleSeekDetailPage/>},
        ]
      },
      // Storefront Auth (standalone page, no layout)
      {path:"/auth/login",element:<StorefrontAuthTheme><CustomerAuth/></StorefrontAuthTheme>},
      {path:"/auth/signup",element:<StorefrontAuthTheme><CustomerAuth/></StorefrontAuthTheme>},

      // ── Food Delivery Routes (separate themed app) ──
      {
        path:"/food",
        element:<FoodApp/>,
        children:[
          {index:true,element:<FoodHome/>},
          {path:"restaurants",element:<BrowseRestaurants/>},
          {path:"restaurant/:slug",element:<RestaurantDetail/>},
          {path:"cart",element:<FoodCartPage/>},
          {path:"checkout",element:<FoodCheckout/>},
          {path:"order/:code",element:<FoodOrderTrack/>},
          // Not ProtectedRoute: that navigates away to the standalone /auth/login
          // page, which drops the food layout — and with it the bottom tab bar,
          // stranding a signed-out phone user on a bare form. FoodMyOrders renders
          // its own sign-in prompt inside the layout instead.
          {path:"orders",element:<FoodMyOrders/>},
          // Public by design — the approval gate is the PENDING status, not auth.
          {path:"partner",element:<BecomePartner/>},
        ]
      },

      // ── Vendor Routes (restaurant-owner dashboard) ──
      // Gated by role, not just auth: VendorRoute decodes the JWT (see utils/VendorRoute.js)
      // and requires role === 'Restaurant'. The backend independently enforces owner-scoping
      // on every vendor/* endpoint (request.user.restaurant), so this gate is UX only, not
      // the security boundary.
      {
        path:"/vendor",
        element:<VendorRoute element={<VendorLayout/>}/>,
        children:[
          {index:true,element:<VendorRestaurant/>},
          {path:"menu",element:<VendorMenu/>},
          {path:"orders",element:<VendorOrders/>},
        ]
      },

      // ── Rider dashboard (role: Rider) ──
      // Riders get their own login route. Routing them through the customer page
      // at /auth/login sent them to the storefront homepage after signing in,
      // because that page defaults its post-login redirect to "/".
      {path:"/rider/login",element:<RiderLogin/>},
      {path:"/rider",element:<ProtectedRoute element={<RiderDashboard/>}/>},

      // ── Legacy unprefixed admin links ─────────────────────────────────
      // Old admin pages navigate('/form/…') / navigate('/manage/…') without
      // the /admin prefix (fixed at the call sites, but stale cached bundles
      // and old bookmarks still hit these). Bounce them into /admin instead
      // of the 404 page. No legitimate storefront route uses these prefixes.
      {path:"/form/*",element:<AdminPrefixRedirect/>},
      {path:"/manage/*",element:<AdminPrefixRedirect/>},
      {path:"/create/*",element:<AdminPrefixRedirect/>},

      // ── Admin Routes ──
      // Module homes (/admin/shop|food|news) are the per-business dashboards;
      // /admin index redirects to the last-used one (AdminIndex). All legacy
      // /admin/manage/* pages keep their paths, now grouped by the switcher.
      {path:"/admin/auth",element:<Auth/>},
      {
        path:"/admin",
        element:<AdminRoute element={<Layout/>}/>,
        errorElement:<AdminRoute element={<Layout childPage={<Error404Page/>}/>}/>,
        children:[
          {index:true,element:<ProtectedRoute element={<AdminIndex/>}/>},
          {path:"shop",element:<ProtectedRoute element={<ModuleControlCenter module="shop"/>}/>},
          {path:"shop/control-center",element:<ProtectedRoute element={<Navigate to="/admin/shop?tab=automation" replace/>}/>},
          {path:"food",element:<ProtectedRoute element={<ModuleControlCenter module="food"/>}/>},
          {path:"print",element:<ProtectedRoute element={<ModuleControlCenter module="print"/>}/>},
          {path:"news",element:<ProtectedRoute element={<ModuleControlCenter module="news"/>}/>},
          {path:"home",element:<ProtectedRoute element={<AdminIndex/>}/>},
          {path:"form/:formName",element:<ProtectedRoute element={<DynamicForm/>}/>},
          {path:"form/:formName/:id",element:<ProtectedRoute element={<DynamicForm/>}/>},
          {path:"manage/category",element:<ProtectedRoute element={<ManageCategories/>}/>},
          {path:"manage/product",element:<ProtectedRoute element={<ManageProducts/>}/>},
          {path:"manage/product-import",element:<ProtectedRoute element={<ImportProducts/>}/>},
          // Per-source entry points (sidebar: Import from Fabrilife / Arogga).
          // Same screen, source pre-selected and locked.
          {path:"manage/import/:sourceSlug",element:<ProtectedRoute element={<ImportProducts/>}/>},
          {path:"manage/warehouse",element:<ProtectedRoute element={<ManageWarhouse/>}/>},
          {path:"manage/users",element:<ProtectedRoute element={<ManageUsers/>}/>},
          {path:"manage/moduleurls",element:<ProtectedRoute element={<ManageModuleUrls/>}/>},
          {path:"create/po",element:<ProtectedRoute element={<CreatePurchaseOrder/>}/>},
          {path:"create/po/:id",element:<ProtectedRoute element={<CreatePurchaseOrder/>}/>},
          {path:"manage/purchaseorder",element:<ProtectedRoute element={<ManagePurchaseOrder/>}/>},
          {path:"manage/salesorder",element:<ProtectedRoute element={<ManageSalesOrder/>}/>},
          {path:"manage/customers",element:<ProtectedRoute element={<ManageCustomers/>}/>},
          {path:"manage/food/dashboard",element:<ProtectedRoute element={<FoodDashboard/>}/>},
          {path:"manage/food/restaurants",element:<ProtectedRoute element={<ManageRestaurants/>}/>},
          {path:"manage/food/restaurants/:id",element:<ProtectedRoute element={<RestaurantDetailAdmin/>}/>},
          {path:"manage/food/zones",element:<ProtectedRoute element={<ManageZones/>}/>},
          {path:"manage/food/orders",element:<ProtectedRoute element={<ManageFoodOrders/>}/>},
          {path:"manage/food/menu",element:<ProtectedRoute element={<FoodMenuManager/>}/>},
          {path:"manage/food/coupons",element:<ProtectedRoute element={<ManageCoupons/>}/>},
          {path:"manage/food/riders",element:<ProtectedRoute element={<ManageRiders/>}/>},
          {path:"manage/food/payments",element:<ProtectedRoute element={<FoodPayments/>}/>},
          {path:"manage/food/partners",element:<ProtectedRoute element={<PartnerApplications/>}/>},
          {path:"manage/food/rider-cash",element:<ProtectedRoute element={<RiderCash/>}/>},
          {path:"manage/chat/inbox",element:<ProtectedRoute element={<ChatInbox/>}/>},
          {path:"manage/banners",element:<ProtectedRoute element={<ManageBanners/>}/>},
          {path:"manage/nobleseek",element:<ProtectedRoute element={<ManageNobleSeek/>}/>},
          {path:"manage/analytics",element:<ProtectedRoute element={<ManageAnalytics/>}/>},
          {path:"manage/affiliate",element:<ProtectedRoute element={<ManageAffiliateProducts/>}/>},
          {path:"manage/amazon-picks",element:<ProtectedRoute element={<ManageAmazonPicks/>}/>},
          {path:"manage/print/requests",element:<ProtectedRoute element={<ManagePrintRequests/>}/>},
          {path:"manage/print/setup",element:<ProtectedRoute element={<PrintSetup/>}/>},
          {path:"manage/print/press-orders",element:<ProtectedRoute element={<ManagePressOrders/>}/>},
          {path:"manage/print/catalog",element:<ProtectedRoute element={<PressCatalogSetup/>}/>},
          {path:"manage/print/corporate",element:<ProtectedRoute element={<ManageCorporate/>}/>},
          {path:"manage/print/showcase",element:<ProtectedRoute element={<ManageShowcase/>}/>},
          {path:"*",element:<Error404Page/>},
        ]},
    ]
  ), [])

  // SPA pageviews: createBrowserRouter does client-side transitions with no
  // full reload, so the gtag snippet in index.html only sees the first load.
  // Subscribing here covers every storefront / food / admin route in one place.
  useEffect(() => {
    trackPageview(window.location.pathname + window.location.search);
    const unsub = router.subscribe((state) => {
      trackPageview(state.location.pathname + state.location.search);
    });
    return unsub;
  }, [router])

  return (
    <>
        {/* Installed-app only: covers the handover from the system splash. */}
        <AppSplash/>
        {/* One boundary above the router catches every lazy route chunk. */}
        <Suspense fallback={<RouteFallback/>}>
          <RouterProvider router={router}/>
        </Suspense>
        <InstallPrompt router={router}/>
        <Analytics/>
        <SpeedInsights/>
        <ToastContainer position="bottom-right" theme='colored' autoclose={3000} hideProgressBar={false} style={{marginBottom:'30px'}}/>
    </>
  );
}

export default App;
