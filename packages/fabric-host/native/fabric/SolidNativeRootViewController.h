#pragma once

#import <UIKit/UIKit.h>

NS_ASSUME_NONNULL_BEGIN

// Root view controller for Solid Native iOS scenes. Owns view-controller-based
// status-bar appearance so Solid Native's owner-bound StatusBar component works
// on iOS 27+ (where legacy UIApplication status-bar APIs are no-ops) as well as
// earlier iOS releases.
@interface SolidNativeRootViewController : UIViewController

- (void)setSolidNativeStatusBarStyle:(UIStatusBarStyle)style
                            animated:(BOOL)animated;
- (void)setSolidNativeStatusBarHidden:(BOOL)hidden
                            animation:(UIStatusBarAnimation)animation;

@end

NS_ASSUME_NONNULL_END
