#import "SolidNativeRootViewController.h"

namespace {

constexpr NSTimeInterval StatusBarTransitionDuration = 0.25;

} // namespace

@implementation SolidNativeRootViewController {
  UIStatusBarStyle _preferredStatusBarStyle;
  BOOL _prefersStatusBarHidden;
  UIStatusBarAnimation _preferredStatusBarUpdateAnimation;
}

- (instancetype)initWithNibName:(nullable NSString *)nibNameOrNil
                         bundle:(nullable NSBundle *)nibBundleOrNil {
  if (self = [super initWithNibName:nibNameOrNil bundle:nibBundleOrNil]) {
    _preferredStatusBarStyle = UIStatusBarStyleDefault;
    _prefersStatusBarHidden = NO;
    _preferredStatusBarUpdateAnimation = UIStatusBarAnimationNone;
  }
  return self;
}

- (UIStatusBarStyle)preferredStatusBarStyle {
  return _preferredStatusBarStyle;
}

- (BOOL)prefersStatusBarHidden {
  return _prefersStatusBarHidden;
}

- (UIStatusBarAnimation)preferredStatusBarUpdateAnimation {
  return _preferredStatusBarUpdateAnimation;
}

- (nullable UIViewController *)childViewControllerForStatusBarStyle {
  return nil;
}

- (nullable UIViewController *)childViewControllerForStatusBarHidden {
  return nil;
}

- (void)setSolidNativeStatusBarStyle:(UIStatusBarStyle)style
                            animated:(BOOL)animated {
  NSAssert(
      NSThread.isMainThread,
      @"SolidNativeRootViewController status-bar updates must run on the main thread.");
  if (_preferredStatusBarStyle == style) return;
  _preferredStatusBarStyle = style;
  if (animated) {
    [UIView animateWithDuration:StatusBarTransitionDuration
                     animations:^{
                       [self setNeedsStatusBarAppearanceUpdate];
                     }];
  } else {
    [self setNeedsStatusBarAppearanceUpdate];
  }
}

- (void)setSolidNativeStatusBarHidden:(BOOL)hidden
                            animation:(UIStatusBarAnimation)animation {
  NSAssert(
      NSThread.isMainThread,
      @"SolidNativeRootViewController status-bar updates must run on the main thread.");
  if (_prefersStatusBarHidden == hidden &&
      _preferredStatusBarUpdateAnimation == animation) {
    return;
  }
  _prefersStatusBarHidden = hidden;
  _preferredStatusBarUpdateAnimation = animation;
  if (animation != UIStatusBarAnimationNone) {
    [UIView animateWithDuration:StatusBarTransitionDuration
                     animations:^{
                       [self setNeedsStatusBarAppearanceUpdate];
                     }];
  } else {
    [self setNeedsStatusBarAppearanceUpdate];
  }
}

@end
