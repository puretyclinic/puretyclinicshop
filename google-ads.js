const { GoogleAdsApi } = require('google-ads-api');

let client = null;
let customer = null;

function getClient() {
  if (client) return client;
  const clientId = process.env.GOOGLE_ADS_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_ADS_CLIENT_SECRET;
  const developerToken = process.env.GOOGLE_ADS_DEVELOPER_TOKEN;
  if (!clientId || !clientSecret || !developerToken) {
    console.log('[google-ads] Missing credentials — API disabled');
    return null;
  }
  client = new GoogleAdsApi({
    client_id: clientId,
    client_secret: clientSecret,
    developer_token: developerToken,
  });
  return client;
}

function getCustomer() {
  if (customer) return customer;
  const c = getClient();
  if (!c) return null;
  const customerId = process.env.GOOGLE_ADS_CUSTOMER_ID;
  const refreshToken = process.env.GOOGLE_ADS_REFRESH_TOKEN;
  if (!customerId || !refreshToken) {
    console.log('[google-ads] Missing customer ID or refresh token');
    return null;
  }
  customer = c.Customer({
    customer_id: customerId.replace(/-/g, ''),
    refresh_token: refreshToken,
  });
  return customer;
}

async function testConnection() {
  try {
    const cust = getCustomer();
    if (!cust) return { ok: false, error: 'Missing credentials' };
    const results = await cust.query(`
      SELECT customer.id, customer.descriptive_name, customer.currency_code, customer.time_zone
      FROM customer
      LIMIT 1
    `);
    if (results.length > 0) {
      const info = results[0].customer;
      return { ok: true, id: info.id, name: info.descriptive_name, currency: info.currency_code, timezone: info.time_zone };
    }
    return { ok: false, error: 'No customer data returned' };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function listCampaigns() {
  const cust = getCustomer();
  if (!cust) return [];
  const results = await cust.query(`
    SELECT
      campaign.id, campaign.name, campaign.status,
      campaign.advertising_channel_type,
      campaign_budget.amount_micros
    FROM campaign
    ORDER BY campaign.name
  `);
  return results.map(r => ({
    id: r.campaign.id,
    name: r.campaign.name,
    status: r.campaign.status,
    channelType: r.campaign.advertising_channel_type,
    budgetMicros: r.campaign_budget?.amount_micros,
  }));
}

async function listAdGroups(campaignId) {
  const cust = getCustomer();
  if (!cust) return [];
  const cid = parseInt(campaignId, 10);
  if (!cid || isNaN(cid)) return [];
  const results = await cust.query(`
    SELECT ad_group.id, ad_group.name, ad_group.status
    FROM ad_group
    WHERE campaign.id = ${cid}
    ORDER BY ad_group.name
  `);
  return results.map(r => ({
    id: r.ad_group.id,
    name: r.ad_group.name,
    status: r.ad_group.status,
  }));
}

async function listAds(campaignId) {
  const cust = getCustomer();
  if (!cust) return [];
  let query = `
    SELECT
      ad_group_ad.ad.id,
      ad_group_ad.ad.type,
      ad_group_ad.ad.responsive_search_ad.headlines,
      ad_group_ad.ad.responsive_search_ad.descriptions,
      ad_group_ad.ad.final_urls,
      ad_group_ad.status,
      ad_group.name,
      campaign.name
    FROM ad_group_ad
  `;
  if (campaignId) {
    const cid = parseInt(campaignId, 10);
    if (!cid || isNaN(cid)) return [];
    query += ` WHERE campaign.id = ${cid}`;
  }
  query += ` ORDER BY campaign.name, ad_group.name`;
  const results = await cust.query(query);
  return results.map(r => ({
    adId: r.ad_group_ad.ad.id,
    type: r.ad_group_ad.ad.type,
    headlines: r.ad_group_ad.ad.responsive_search_ad?.headlines || [],
    descriptions: r.ad_group_ad.ad.responsive_search_ad?.descriptions || [],
    finalUrls: r.ad_group_ad.ad.final_urls || [],
    status: r.ad_group_ad.status,
    adGroupName: r.ad_group.name,
    campaignName: r.campaign.name,
  }));
}

async function getAccountPerformance(days = 30) {
  const cust = getCustomer();
  if (!cust) return null;
  const allowedRanges = { 7: 'LAST_7_DAYS', 14: 'LAST_14_DAYS', 30: 'LAST_30_DAYS', 90: 'THIS_QUARTER' };
  const range = allowedRanges[days] || 'LAST_30_DAYS';
  const results = await cust.query(`
    SELECT
      metrics.impressions,
      metrics.clicks,
      metrics.cost_micros,
      metrics.conversions,
      metrics.average_cpc
    FROM customer
    WHERE segments.date DURING ${range}
  `);
  if (results.length === 0) return null;
  let impressions = 0, clicks = 0, costMicros = 0, conversions = 0;
  results.forEach(r => {
    impressions += r.metrics.impressions || 0;
    clicks += r.metrics.clicks || 0;
    costMicros += r.metrics.cost_micros || 0;
    conversions += r.metrics.conversions || 0;
  });
  return {
    impressions, clicks,
    cost: costMicros / 1_000_000,
    conversions,
    ctr: impressions > 0 ? (clicks / impressions * 100).toFixed(2) + '%' : '0%',
    avgCpc: clicks > 0 ? '$' + (costMicros / clicks / 1_000_000).toFixed(2) : '$0.00',
  };
}

module.exports = { getClient, getCustomer, testConnection, listCampaigns, listAdGroups, listAds, getAccountPerformance };
