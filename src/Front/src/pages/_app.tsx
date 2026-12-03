import type { AppProps } from 'next/app';
import { I18nProvider } from 'next-localization';
import { SitecorePageProps } from 'lib/page-props';
import { Open_Sans } from 'next/font/google';
import { SessionProvider } from 'next-auth/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { createQueryClient } from 'lib/queryClient';
import Bootstrap from 'src/Bootstrap';
import { useGlobalCSS } from 'hooks/useGlobalCSS';
import { FeatureFlagsProvider } from 'providers/featureFlags';

import {
  PersonalizeProvider,
  ModalProvider,
  UserSessionProvider,
  HeaderNavigationProvider,
  SearchProvider,
  StandalonePricesProvider,
  IdleTimeoutProvider,
  ShopperContextProvider,
  CartIdentityProvider,
} from 'providers/index';

import 'styles/globals.css';
import 'swiper/css';

const openSans = Open_Sans({
  subsets: ['latin'],
  variable: '--font-open-sans',
});

function App({ Component, pageProps: { session, ...pageProps } }: AppProps<SitecorePageProps>) {
  const { dictionary, ...rest } = pageProps;

  // Lazy initializer: `useRef(new QueryClient())` built (and discarded) a new client every render.
  const [queryClient] = useState(createQueryClient);

  // Load global CSS
  useGlobalCSS();

  return (
    <>
      <Bootstrap {...pageProps} />

      {/*
        // Use the next-localization (w/ rosetta) library to provide our translation dictionary to the app.
        // Note Next.js does not (currently) provide anything for translation, only i18n routing.
        // If your app is not multilingual, next-localization and references to it can be removed.
      */}

      <QueryClientProvider client={queryClient}>
        <SessionProvider session={session} refetchInterval={15 * 60}>
          <IdleTimeoutProvider>
            {/* Flags wrap UserSessionProvider so session currency can honor CAD_Currency. */}
            <FeatureFlagsProvider flags={pageProps.featureFlags}>
              <UserSessionProvider>
                <ShopperContextProvider>
                  <CartIdentityProvider>
                    <StandalonePricesProvider>
                      <HeaderNavigationProvider>
                        <SearchProvider>
                          <PersonalizeProvider>
                            <ModalProvider>
                              <I18nProvider lngDict={dictionary} locale={pageProps.locale}>
                                <div className={`${openSans.variable} font-sans flex flex-col`}>
                                  <Component {...rest} />
                                </div>
                              </I18nProvider>
                            </ModalProvider>
                          </PersonalizeProvider>
                        </SearchProvider>
                      </HeaderNavigationProvider>
                    </StandalonePricesProvider>
                  </CartIdentityProvider>
                </ShopperContextProvider>
              </UserSessionProvider>
            </FeatureFlagsProvider>
          </IdleTimeoutProvider>
        </SessionProvider>
      </QueryClientProvider>
    </>
  );
}

export default App;
