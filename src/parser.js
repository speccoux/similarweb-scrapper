const { safeRound } = require('./utils');

// ============================================================================
// RESPONSE FINDER
// ============================================================================

const findResponseByPattern = (capturedResponses, pattern) => {
  for (const [url, data] of capturedResponses.entries()) {
    if (url.includes(pattern)) {
      return data;
    }
  }
  return null;
};

// ============================================================================
// DATA PARSING
// ============================================================================

const parseData = (domain, capturedResponses) => {
  const data = {
    domain,
    last_sync_date: new Date().toISOString(),
  };

  // ========== Similar Sites ==========
  const similarSitesResponse = findResponseByPattern(
    capturedResponses,
    'api/WebsiteOverview/getsimilarsites'
  );
  if (similarSitesResponse) {
    const sitesArray = Array.isArray(similarSitesResponse) 
      ? similarSitesResponse 
      : (similarSitesResponse.data || []);
    if (Array.isArray(sitesArray) && sitesArray.length > 0) {
      const sites = sitesArray.map(s => s.Domain || s.DomainWithoutSub);
      data.similar_sites = sites.join('|');
    }
  }

  // ========== Engagement Visits ==========
  const engagementVisitsResponse = findResponseByPattern(
    capturedResponses,
    'EngagementVisits/SingleMetric'
  );
  if (engagementVisitsResponse?.Data?.[domain]) {
    const engData = engagementVisitsResponse.Data[domain];
    data.engagement_visits = safeRound(engData.TotalVisits);
    data.engagement_change_pct = safeRound(engData.Change * 100);
  }

  // ========== Web Ranks ==========
  const webRanksResponse = findResponseByPattern(capturedResponses, 'WebRanks/SingleMetric');
  if (webRanksResponse?.Data?.[domain]) {
    const ranks = webRanksResponse.Data[domain];
    data.global_rank = ranks.GlobalRank?.Value || null;
    data.country_rank = ranks.CountryRank?.Value || null;
    data.category_rank = ranks.CategoryRank?.Value || null;
    data.category = ranks.Category || null;
    data.country_code = ranks.Country || null;
  }

  // ========== Desktop vs Mobile ==========
  const deskMobileResponse = findResponseByPattern(
    capturedResponses,
    'EngagementDesktopVsMobileVisits'
  );
  if (deskMobileResponse?.Data?.[domain]) {
    const items = deskMobileResponse.Data[domain];
    data.desktop_visits = safeRound(items.Desktop);
    data.mobile_web_visits = safeRound(items['Mobile Web']);
  }

  // ========== Engagement Overview (bounce rate, avg visits, etc) ==========
  const engagementOverviewResponse = findResponseByPattern(
    capturedResponses,
    'EngagementOverview/Table'
  );
  if (engagementOverviewResponse?.Data && engagementOverviewResponse.Data.length > 0) {
    const overview = engagementOverviewResponse.Data[0];
    data.bounce_rate = safeRound(overview.BounceRate * 100);
    data.avg_monthly_visits = safeRound(overview.AvgMonthVisits);
    data.avg_visit_duration_sec = safeRound(overview.AvgVisitDuration);
    data.pages_per_visit = safeRound(overview.PagesPerVisit);
    data.total_page_views = safeRound(overview.TotalPagesViews);
  }

  // ========== Traffic Sources ==========
  const trafficResponse = findResponseByPattern(capturedResponses, 'TrafficSourcesOverview');
  
  // Try both response structures: Data.Total[domain] or Data[domain]
  let sources = null;
  if (trafficResponse?.Data?.Total?.[domain]) {
    sources = trafficResponse.Data.Total[domain];
  } else if (trafficResponse?.Data?.[domain]) {
    sources = trafficResponse.Data[domain];
  }
  
  if (sources) {
    // Calculate total
    const totalTraffic = Object.values(sources).reduce((sum, val) => sum + (val || 0), 0);

    // Map field names (API uses "Mail" instead of "Email")
    // Use nullish coalescing to preserve 0 as a valid value
    const organicSearch = sources['Organic Search'] ?? null;
    const paidSearch = sources['Paid Search'] ?? null;
    const social = sources.Social ?? null;
    const email = sources.Email ?? sources.Mail ?? null; // Handle both "Email" and "Mail"
    const paidReferrals = sources['Paid Referrals'] ?? null;
    const direct = sources.Direct ?? null;
    const referrals = sources.Referrals ?? null;

    // Extract each source with percentage (only calculate if value exists and total > 0)
    const trafficSources = {
      organic_search_traffic: safeRound(organicSearch),
      organic_search_traffic_pct: organicSearch && totalTraffic > 0 ? safeRound((organicSearch / totalTraffic) * 100) : null,
      paid_search_traffic: safeRound(paidSearch),
      paid_search_traffic_pct: paidSearch && totalTraffic > 0 ? safeRound((paidSearch / totalTraffic) * 100) : null,
      social_traffic: safeRound(social),
      social_traffic_pct: social && totalTraffic > 0 ? safeRound((social / totalTraffic) * 100) : null,
      email_traffic: safeRound(email),
      email_traffic_pct: email && totalTraffic > 0 ? safeRound((email / totalTraffic) * 100) : null,
      paid_referrals_traffic: safeRound(paidReferrals),
      paid_referrals_traffic_pct: paidReferrals && totalTraffic > 0 ? safeRound((paidReferrals / totalTraffic) * 100) : null,
      direct_traffic: safeRound(direct),
      direct_traffic_pct: direct && totalTraffic > 0 ? safeRound((direct / totalTraffic) * 100) : null,
      referral_traffic: safeRound(referrals),
      referral_traffic_pct: referrals && totalTraffic > 0 ? safeRound((referrals / totalTraffic) * 100) : null,
      total_traffic: safeRound(totalTraffic),
    };

    Object.assign(data, trafficSources);
  }

  return data;
};

module.exports = {
  parseData,
  findResponseByPattern,
};

