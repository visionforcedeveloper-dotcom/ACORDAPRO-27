#import <React/RCTViewManager.h>

@interface RCT_EXTERN_MODULE(PoseCameraViewManager, RCTViewManager)

RCT_EXPORT_VIEW_PROPERTY(onPoseDetected, RCTBubblingEventBlock)
RCT_EXPORT_VIEW_PROPERTY(exerciseType, NSString)
RCT_EXPORT_VIEW_PROPERTY(targetCount, NSInteger)

@end
