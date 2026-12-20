'use strict';
(function(){
  const VERSION='20260930.2';
  const LOOKAHEAD=8;
  const mobile=window.matchMedia?.('(max-width: 760px)')?.matches;
  const YIELD_EVERY=5;
  const warmed=new Set();
  const startedAt=typeof performance!=='undefined'&&performance.now?performance.now():Date.now();

  function add(src,id){
    return new Promise((resolve,reject)=>{
      if(document.getElementById(id)){resolve();return}
      const s=document.createElement('script');
      s.id=id;s.src=src;s.async=false;s.onload=()=>resolve();s.onerror=()=>{s.remove();reject(new Error('Không tải được '+src))};
      document.body.appendChild(s);
    });
  }

  function preload(src){
    if(!src||warmed.has(src))return;
    warmed.add(src);
    try{
      if(document.querySelector(`link[rel="preload"][href="${src}"]`))return;
      const link=document.createElement('link');
      link.rel='preload';link.as='script';link.href=src;
      document.head.appendChild(link);
    }catch{}
  }

  function preloadWindow(items,start,count){
    const end=Math.min(items.length,start+count);
    for(let i=start;i<end;i++)preload(Array.isArray(items[i])?items[i][0]:items[i]);
  }

  function yieldToBrowser(){
    return new Promise(resolve=>{
      if(document.hidden||typeof requestAnimationFrame!=='function'){setTimeout(resolve,0);return}
      const t=setTimeout(resolve,120);requestAnimationFrame(()=>{clearTimeout(t);resolve()});
    });
  }

  async function loadSequence(items,{lookahead=0,yieldEvery=0}={}){
    for(let i=0;i<items.length;i++){
      if(lookahead)preloadWindow(items,i,lookahead);
      const [src,id]=items[i];
      try{await add(src,id)}catch{await new Promise(r=>setTimeout(r,400));await add(src,id)}
      if(yieldEvery&&(i+1)%yieldEvery===0&&i+1<items.length)await yieldToBrowser();
    }
  }

  function waitForAuth(){
    return new Promise((resolve,reject)=>{
      let poll=null,tries=0,settled=false,reloadIssued=false;
      const finish=api=>{if(settled)return;settled=true;if(poll)clearInterval(poll);resolve(api)};
      const bind=()=>{
        const api=window.LBGAuth;if(!api)return false;
        if(poll){clearInterval(poll);poll=null}
        if(typeof api.onLogout==='function'&&!api.__lbgRuntimeReloadBound){
          api.__lbgRuntimeReloadBound=true;
          api.onLogout(()=>{if(!settled||reloadIssued)return;reloadIssued=true;try{window.location.reload()}catch{}});
        }
        if(api.profile&&!api.profile.must_change_password&&api.readyNotified){finish(api);return true}
        if(typeof api.onReady==='function')api.onReady(()=>finish(api));
        return true;
      };
      if(bind())return;
      poll=setInterval(()=>{
        tries++;
        if(bind())return;
        if(tries>300){clearInterval(poll);poll=null;reject(new Error('Hệ thống đăng nhập chưa sẵn sàng.'))}
      },100);
    });
  }

  window.LBG_PRODUCTION=true;
  window.LBGRuntimeLoader={version:VERSION,lookahead:LOOKAHEAD,yieldEvery:YIELD_EVERY,startedAt};
  add('light-orange-theme-v2.js?v=20260808.7','lbgLightOrangeThemeV2').catch(console.error);

  (async()=>{
    try{
      const preAuth=[
        ['school-year-week1-official-v1.js?v=20260903.1','lbgSchoolYearWeek1OfficialV1Script'],
        ['login-submit-hotfix-v1.js?v=20260808.10','lbgLoginSubmitHotfixV1'],
        ['password-change-hotfix-v1.js?v=20260810.2','lbgPasswordChangeHotfixV1']
      ];
      preloadWindow(preAuth,0,preAuth.length);
      await loadSequence(preAuth);
      await waitForAuth();

      const reportCore=[
        ['tkb-parser-v2.js?v=20261018.1-124-125','lbgTkbParserV2Script'],
        ['tkb-parser-school-name-fix-v1.js?v=20261018.2-124','lbgTkbParserSchoolNameFixV1Script'],
        ['tkb-atomic-teaching-v1.js?v=20260906.1','lbgTkbAtomicTeachingV1Script'],
        ['tkb-parser-bridge-v2.js?v=20260906.3','lbgTkbParserBridgeV2Script'],
        ['teaching-plan-progress-v1.js?v=20261029.1','lbgTeachingPlanProgressV1Script'],
        ['conflict-check-v8.js?v=20260909.1','lbgConflictCheckV8Script'],
        ['ga-suggestion-v7.js?v=20261122.5','lbgGaSuggestionV7Script'],
        ['ga-suggestion-cross-version-v1.js?v=20261113.3-127','lbgGaSuggestionCrossVersionV1Script']
      ];
      preloadWindow(reportCore,0,mobile?3:reportCore.length);
      await loadSequence(reportCore,mobile?{lookahead:3,yieldEvery:2}:{});
      window.LBGRuntimeLoader.reportCoreReady=true;
      window.LBGRuntimeLoader.reportCoreFinishedAt=typeof performance!=='undefined'&&performance.now?performance.now():Date.now();
      document.dispatchEvent(new CustomEvent('lbg-report-core-ready',{detail:{version:VERSION}}));

      const modules=[
        ['sheets-sync-security-v1.js?v=20260909.2','lbgSheetsSyncSecurityV1Script'],
        ['sheets-classraw-hotfix-v1.js?v=20260907.1','lbgSheetsClassRawHotfixV1Script'],
        ['branding-runtime-v2.js?v=20261106.1','lbgBrandingRuntimeV2'],
        ['access-control-v1.js?v=20260806.2-126','lbgAccessControlV1'],
        ['self-access-guarantee-v1.js?v=20260806.1','lbgSelfAccessGuaranteeV1'],
        ['teacher-select-refresh-v1.js?v=20260807.3-126','lbgTeacherSelectRefreshV1'],
        ['group-management-v1.js?v=20260804.2','lbgGroupManagementV1'],
        ['report-group-picker-v1.js?v=20260907.3-125','lbgReportGroupPickerV1Script'],
        ['group-delete-v1.js?v=20260810.1','lbgGroupDeleteV1'],
        ['group-member-remove-v1.js?v=20260810.1','lbgGroupMemberRemoveV1'],
        ['checkin-admin-polish-v1.js?v=20260815.1','lbgCheckinAdminPolishV1'],
        ['checkin-permission-admin-v3.js?v=20260811.3','lbgCheckinPermissionAdminV3Script'],
        ['checkin-permission-leader-context-v1.js?v=20260811.1','lbgCheckinPermissionLeaderContextV1'],
        ['teacher-code-linking-v2.js?v=20260807.3','lbgTeacherCodeLinkingV2'],
        ['teacher-code-search-v1.js?v=20260811.1','lbgTeacherCodeSearchV1'],
        ['global-specialist-v1.js?v=20260808.1','lbgGlobalSpecialistV1'],
        ['manager-permissions-v1.js?v=20260808.2','lbgManagerPermissionsV1'],
        ['manager-cloud-bridge-v1.js?v=20260808.2','lbgManagerCloudBridgeV1'],
        ['branding-settings-v1.js?v=20260805.1','lbgBrandingSettingsV1'],
        ['branding-header-fix-v1.js?v=20260805.1','lbgBrandingHeaderFixV1'],
        ['ui-redesign-v1.js?v=20261106.1','lbgUiRedesignV1'],
        ['report-pay-rules-v1.js?v=20260908.1','lbgReportPayRulesV1Script'],
        ['report-engine-v4.js?v=20261127.2-126-127','lbgReportEngineV4Script'],
        ['sheets-ga-sync-compat-v1.js?v=20260906.1','lbgSheetsGaSyncCompatV1Script'],
        ['week-number-guard-v2.js?v=20260903.2','lbgWeekNumberGuardV2Script'],
        ['mobile-polish-v2.js?v=20260807.4','lbgMobilePolishV2'],
        ['ui-nav-dedupe-fix-v1.js?v=20260808.5','lbgUiNavDedupeFixV1'],
        ['dashboard-finish-v1.js?v=20260808.8-126','lbgDashboardFinishV1'],
        ['checkin-history-order-v1.js?v=20260810.1','lbgCheckinHistoryOrderV1'],
        ['monthly-calendar-v3.js?v=20260927.1','lbgMonthlyCalendarV3Script'],
        ['final-visual-fix-v1.js?v=20260808.11','lbgFinalVisualFixV1Script'],
        ['section-order-fix-v1.js?v=20260808.13','lbgSectionOrderFixV1Script'],
        ['typography-polish-v1.js?v=20260808.14','lbgTypographyPolishV1Script'],
        ['monthly-teacher-search-v1.js?v=20260808.16-126','lbgMonthlyTeacherSearchV1Script'],
        ['role-privacy-polish-v1.js?v=20260814.2','lbgRolePrivacyPolishV1Script'],
        ['production-mode-v1.js?v=20260909.4','lbgProductionModeV1Script'],
        ['sidebar-compact-readable-v1.js?v=20260811.3','lbgSidebarCompactReadableV1'],
        ['readability-targeted-v2.js?v=20260811.1','lbgReadabilityTargetedV2'],
        ['checkin-daily-monitor-v1.js?v=20260812.1','lbgCheckinDailyMonitorV1'],
        ['checkin-member-window-v1.js?v=20260812.2','lbgCheckinMemberWindowV1'],
        ['checkin-tomorrow-report-v2.js?v=20260814.3','lbgCheckinTomorrowReportV2Script'],
        ['checkin-tomorrow-order-v1.js?v=20260906.1','lbgCheckinTomorrowOrderV1Script'],
        ['schedule-ack-flexible-access-v1.js?v=20260814.2','lbgScheduleAckFlexibleAccessV1Script'],
        ['schedule-ack-list-ux-v3.js?v=20260814.5','lbgScheduleAckListUxV3Script'],
        ['schedule-ack-permission-visual-v1.js?v=20260814.1','lbgScheduleAckPermissionVisualV1Script'],
        ['schedule-ack-history-sort-v1.js?v=20260904.1','lbgScheduleAckHistorySortV1Script'],
        ['schedule-ack-history-v1.js?v=20260814.2','lbgScheduleAckHistoryV1Script'],
        ['schedule-ack-history-ux-fix-v1.js?v=20260904.1','lbgScheduleAckHistoryUxFixV1Script'],
        ['checkin-manager-review-ux-v2.js?v=20260904.1','lbgCheckinManagerReviewUxV2Script'],
        ['checkin-manual-detail-v1.js?v=20260813.1','lbgCheckinManualDetailV1'],
        ['admin-list-ux-v1.js?v=20260812.1','lbgAdminListUxV1'],
        ['checkin-monitor-compact-ux-v1.js?v=20260904.1','lbgCheckinMonitorCompactUxV1'],
        ['ga-input-visual-fix-v1.js?v=20260903.1','lbgGaInputVisualFixV1Script'],
        ['kns-lesson-detail-v2.js?v=20260909.1-126-127','lbgKnsLessonDetailV2Script']
      ];

      // Giữ nguyên tuyệt đối thứ tự thực thi cũ. Chỉ tải trước một cửa sổ nhỏ
      // để bỏ waterfall mạng và nhường 1 frame sau mỗi vài module để tránh giật UI.
      await loadSequence(modules,{lookahead:mobile?3:LOOKAHEAD,yieldEvery:mobile?2:YIELD_EVERY});
      window.LBGRuntimeLoader.ready=true;
      window.LBGRuntimeLoader.finishedAt=typeof performance!=='undefined'&&performance.now?performance.now():Date.now();
      document.dispatchEvent(new CustomEvent('lbg-runtime-ready',{detail:{version:VERSION}}));
    }catch(error){
      window.LBGRuntimeLoader.error=String(error?.message||error);
      console.error('Không tải được đầy đủ mô-đun hệ thống:',error)
    }
  })();
})();