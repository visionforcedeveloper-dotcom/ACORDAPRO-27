#import <React/RCTBridgeModule.h>

@interface RCT_EXTERN_MODULE(ObjectDetectionModule, NSObject)

RCT_EXTERN_METHOD(detectObject:(NSString *)base64Image
                  targetLabel:(NSString *)targetLabel
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

+ (BOOL)requiresMainQueueSetup { return NO; }

@end
