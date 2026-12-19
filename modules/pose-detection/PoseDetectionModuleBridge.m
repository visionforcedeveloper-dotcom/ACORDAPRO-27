#import <React/RCTBridgeModule.h>

@interface RCT_EXTERN_MODULE(PoseDetectionModule, NSObject)

RCT_EXTERN_METHOD(detectPose:(NSString *)base64Image
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

RCT_EXTERN_METHOD(detectObject:(NSString *)base64Image
                  targetLabel:(NSString *)targetLabel
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

+ (BOOL)requiresMainQueueSetup { return NO; }

@end
