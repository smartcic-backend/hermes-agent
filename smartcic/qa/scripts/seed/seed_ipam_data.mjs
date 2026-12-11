// IPAM 種子資料裡探索「種子答案」要用的部分（12-11 從 seed_ipam.mjs 拆出來：種子程式建它，答案照它算筆數，同一份）。
// 行網 Private Pool（UE Pool 來源，依網段群組）
export const PRIVATE_POOLS = [
  { ip_table_name: 'MQN_IP-table', ue_location: 'MQN', start_subnet: '100.65.0.0', cidr: '24', description: 'QA-IPAM種子-Private（MQN）' },
  { ip_table_name: 'MQN_IP-table', ue_location: 'MQN', start_subnet: '100.65.1.0', cidr: '24', description: 'QA-IPAM種子-Private（MQN）全新' },
  { ip_table_name: 'CHO_IP-table', ue_location: 'CHO', start_subnet: '100.66.0.0', cidr: '24', description: 'QA-IPAM種子-Private（CHO）' },
];

// SD 私有網路配發（部門）
export const SD_POOLS = [
  { department_code: 'RAN', start_subnet: '100.64.0.0', cidr: '24', remark: 'QA-IPAM種子-SD（RAN）' },
  { department_code: 'CS', start_subnet: '100.64.1.0', cidr: '24', remark: 'QA-IPAM種子-SD（CS）' },
  { department_code: 'TST', start_subnet: '100.80.0.0', cidr: '16', remark: 'QA-IPAM種子-SD（TST，/16）' },
];

// 種子答案（探索即測試 ③）。Private Pool 搜尋框只搜網段（subnet__icontains）、限左邊選中的群組（預設 CHO）→ 數 CHO 的 100.66.0.0
export const SEED_ANSWERS = [
  { page: '/ipamMobile/#/pool/privatePool', keyword: '100.66.0.0', count: PRIVATE_POOLS.filter((x) => x.ue_location === 'CHO' && x.start_subnet === '100.66.0.0').length, from: 'seed_ipam PRIVATE_POOLS CHO 那筆' },
  { page: '/ipamMobile/#/sdAllocate', keyword: 'QA-IPAM種子-SD', count: SD_POOLS.length, from: 'seed_ipam SD_POOLS（RAN、CS、TST）' },
];
