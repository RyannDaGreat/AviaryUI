// Penguin colony census: total, largest colony, and a status label per colony.
#import <Foundation/Foundation.h>

@interface Colony : NSObject
@property (nonatomic, copy, readonly) NSString *name;
@property (nonatomic, readonly) NSInteger birds;
- (instancetype)initWithName:(NSString *)name birds:(NSInteger)birds;
- (NSString *)status;
@end

@implementation Colony
- (instancetype)initWithName:(NSString *)name birds:(NSInteger)birds {
    if ((self = [super init])) {
        _name = [name copy];
        _birds = birds;
    }
    return self;
}

- (NSString *)status {
    return self.birds >= 1000 ? @"thriving" : self.birds >= 200 ? @"stable" : @"fragile";
}
@end

int main(void) {
    @autoreleasepool {
        NSArray<Colony *> *colonies = @[
            [[Colony alloc] initWithName:@"Ross Point" birds:1240],
            [[Colony alloc] initWithName:@"Cape Ardent" birds:860],
            [[Colony alloc] initWithName:@"Shelf Rock" birds:2310],
            [[Colony alloc] initWithName:@"Little Floe" birds:95],
        ];

        NSInteger total = [[colonies valueForKeyPath:@"@sum.birds"] integerValue];
        Colony *largest = colonies.firstObject;
        for (Colony *c in colonies) {
            if (c.birds > largest.birds) largest = c;
            NSString *name = [c.name stringByPaddingToLength:12 withString:@" " startingAtIndex:0];
            NSLog(@"%@ %5ld  %@", name, (long)c.birds, c.status);
        }

        NSLog(@"Total: %ld", (long)total);
        NSLog(@"Largest: %@ (%ld)", largest.name, (long)largest.birds);
    }
    return 0;
}
