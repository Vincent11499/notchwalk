# Persistent length difference

After matching the marks, subtract each A span and that span's signed ease from its B span. When at least one absolute residual exceeds tolerance and the net residual also exceeds it, report both the net and the failing spans. A positive residual means extra length on B beyond plan. A negative one means a shortfall.

For A spans 80 and 120 mm, B spans 80 and 126, planned ease 0 and 2, the residuals are 0 and +4 mm. At 1 mm tolerance, revisit the second span, including its endpoints and the prescribed ease. Do not distribute the extra length by default.
