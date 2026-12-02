// 手寫（2026-10-14）：IPAM 的卡片式頁面。gen_pom.mjs 只處理表格頁，卡片頁的共用邏輯在 pom/lib/CardPage.ts。
import type { Page } from '@playwright/test';
import { CardPage } from '../lib/CardPage';

/** IPAM固網管理 › TWNIC Pool 管理（頁籤：固定網路／行動網路） */
export class IPAM固網TWNICPool頁 extends CardPage {
  constructor(page: Page) {
    super(page, { path: '/ipamFixed/#/ipPool', listApi: '/ipamapi/ipam/public-ip-pools/', tabs: ['固定網路', '行動網路'] });
  }
}

/** IPAM行動網路管理 › IP Pool管理 › Public Pool（來源：固網配發時業務類型＝行動網路，及行動網路 TWNIC Pool） */
export class IPAM行網IPPool頁 extends CardPage {
  constructor(page: Page) {
    super(page, { path: '/ipamMobile/#/pool', listApi: '/ipamapi/ipam_mobile/public-ip-pool/' });
  }
}
