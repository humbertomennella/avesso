import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir:'./tests',
  timeout:30000,
  expect:{timeout:8000},
  fullyParallel:true,
  workers:process.env.CI?4:undefined,
  retries:1,
  // 'github' gera anotacao por teste falho no job (sem isso a pagina
  // do run so mostra '1 error', sem dizer qual teste quebrou).
  reporter:process.env.CI?[['line'],['github']]:'line',
  use:{
    baseURL:'http://127.0.0.1:4173',
    trace:'retain-on-failure',
    screenshot:'only-on-failure',
  },
  webServer:{
    command:'node tests/helpers/static-server.mjs',
    url:'http://127.0.0.1:4173',
    reuseExistingServer:false,
    timeout:20000,
  },
  projects:[
    {name:'desktop-chromium',use:{...devices['Desktop Chrome'],viewport:{width:1366,height:768}}},
    {name:'desktop-firefox',use:{...devices['Desktop Firefox'],viewport:{width:1366,height:768}}},
    {name:'desktop-webkit',use:{...devices['Desktop Safari'],viewport:{width:1366,height:768}}},
    {name:'mobile-chromium',use:{...devices['Pixel 7'],viewport:{width:412,height:915}}},
    {name:'mobile-webkit',use:{...devices['iPhone 13'],viewport:{width:390,height:844}}},
  ],
});
